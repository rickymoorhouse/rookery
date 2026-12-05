import Anthropic from '@anthropic-ai/sdk';
import { modelClient } from './bakeoff-models.mjs';

// A refusal is a decision, not an outage. Never route around it to another model.
export class RefusalError extends Error {}

export class Models {
  constructor(config, log) {
    this.config = config;
    this.log = log;
    this.client = !config.gateway && config.anthropicApiKey ? new Anthropic({ apiKey: config.anthropicApiKey, maxRetries: 4 }) : null;
    this.usingLocal = !config.gateway && !this.client;
    this.fallbackReason = this.usingLocal ? 'ANTHROPIC_API_KEY is not set' : null;
    this.used = new Set();
  }

  get hasLocal() {
    return Boolean(this.config.localModel);
  }

  // Which models actually answered during this run, for the PR description.
  describe() {
    const names = [...this.used];
    if (!names.length) return 'no model calls';
    return names.join(' and ');
  }

  // tools: [{ name, description, input_schema, localOnly? }]
  // serverTools: Anthropic server tools (web search, web fetch), used only on the API.
  async turn({ system, messages, tools, serverTools = [] }) {
    if (this.config.gateway) {
      const result = await gatewayWriter(this.config.gateway, this.config.model).turn({ system, messages, tools });
      this.used.add(`${this.config.model} (gateway)`);
      return result;
    }
    if (!this.usingLocal) {
      try {
        const result = await this.anthropicTurn({ system, messages, tools, serverTools });
        this.used.add(`${this.config.model} (Anthropic API)`);
        return result;
      } catch (error) {
        if (error instanceof RefusalError || !this.hasLocal) throw error;
        this.fallbackReason = describeError(error);
        this.usingLocal = true;
        this.log(`Anthropic API call failed: ${this.fallbackReason}`);
        this.log(`Falling back to the local model ${this.config.localModel} for the rest of this run.`);
      }
    }
    if (!this.hasLocal) throw new Error(`No Anthropic API key and no local model configured (${this.fallbackReason}).`);
    const result = await this.localTurn({ system, messages, tools });
    this.used.add(`${this.config.localModel} (local)`);
    return result;
  }

  async anthropicTurn({ system, messages, tools, serverTools }) {
    const stream = this.client.beta.messages.stream({
      model: this.config.model,
      max_tokens: 64000,
      system,
      messages,
      tools: [
        ...tools.filter((t) => !t.localOnly).map(({ localOnly, ...t }) => ({ ...t, eager_input_streaming: true })),
        ...serverTools,
      ],
      thinking: { type: 'adaptive' },
      output_config: { effort: this.config.effort },
      // If the model declines for policy reasons, let the API retry on its default substitute.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === 'refusal') {
      const details = message.stop_details;
      throw new RefusalError(`The model declined this task${details?.category ? ` (${details.category})` : ''}.`);
    }
    return { content: message.content, stop_reason: message.stop_reason };
  }

  async localTurn({ system, messages, tools }) {
    return chatTurn({
      url: `${this.config.localBaseUrl}/chat/completions`, apiKey: this.config.localApiKey,
      model: this.config.localModel, timeout: this.config.localTimeoutMs, system, messages, tools,
    });
  }
}

function gatewayWriter(gateway, model) {
  return {
    describe: () => `${model} (gateway)`,
    turn: (input) => chatTurn({
      ...input, url: `${gateway.baseUrl}/chat/completions`, apiKey: gateway.apiKey,
      model, timeout: gateway.timeoutMs,
    }),
  };
}

export function postWriter(config) {
  return config.gateway ? gatewayWriter(config.gateway, config.postModel) : openAIWriter(config);
}

export function editorialTextCall(config, role) {
  const review = role === 'review';
  const model = review ? config.reviewModel : config.postModel;
  const provider = review ? 'anthropic' : 'openai';
  const apiKey = review ? config.anthropicApiKey : config.openaiApiKey;
  const gateway = config.gateway;
  const invoke = gateway
    ? modelClient('compatible', { model, timeoutMs: gateway.timeoutMs, outputLimitField: 'max_completion_tokens' }, gateway.apiKey, `${gateway.baseUrl}/chat/completions`)
    : modelClient(provider, { model }, apiKey);

  return async (input) => {
    const response = await invoke(input);
    if (!response.complete || !response.text?.trim()) throw new Error(`Incomplete response (${response.stop}).`);
    return response.text;
  };
}

export function openAIWriter(config) {
  const responseItems = new WeakMap();
  return {
    describe: () => `${config.postModel} (OpenAI API)`,
    async turn({ system, messages, tools }) {
      const input = messages.flatMap((message) => {
        if (message.role === 'assistant') return responseItems.get(message.content);
        if (typeof message.content === 'string') return [{ role: 'user', content: message.content }];
        return message.content.map((block) => ({
          type: 'function_call_output',
          call_id: block.tool_use_id,
          output: resultText(block.content),
        }));
      });
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.openaiApiKey}` },
        body: JSON.stringify({
          model: config.postModel,
          instructions: system,
          input,
          store: false,
          max_output_tokens: 16000,
          parallel_tool_calls: false,
          tools: tools.map(({ name, description, input_schema }) => ({
            type: 'function', name, description, parameters: input_schema, strict: false,
          })),
        }),
        signal: AbortSignal.timeout(300_000),
      });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({}));
        const requestId = response.headers.get('x-request-id');
        const detail = [error?.code, error?.param, error?.message, requestId].filter(Boolean).join(' · ');
        const safeDetail = config.openaiApiKey ? detail.replaceAll(config.openaiApiKey, '[redacted]') : detail;
        throw new Error(`OpenAI Responses returned HTTP ${response.status}${safeDetail ? ` (${safeDetail.slice(0, 900)})` : ''}.`);
      }
      const body = await response.json();
      if (body.status === 'incomplete' && body.incomplete_details?.reason === 'max_output_tokens') {
        return { content: [], stop_reason: 'max_tokens' };
      }
      if (body.status !== 'completed' || !Array.isArray(body.output)) {
        throw new Error(`OpenAI Responses did not complete (${body.incomplete_details?.reason ?? body.status ?? 'unknown status'}).`);
      }
      const content = [];
      for (const item of body.output) {
        if (item.type === 'function_call') {
          content.push({ type: 'tool_use', id: item.call_id, name: item.name, input: parseToolArguments(item.arguments) });
        }
        if (item.type === 'message') {
          for (const block of item.content) {
            if (block.type === 'refusal') throw new RefusalError('The model declined this task.');
            if (block.type === 'output_text') content.push({ type: 'text', text: block.text });
          }
        }
      }
      // Replay provider items, including encrypted reasoning, with their matching tool outputs.
      responseItems.set(content, body.output);
      return { content, stop_reason: content.some((block) => block.type === 'tool_use') ? 'tool_use' : 'end_turn' };
    },
  };
}

async function chatTurn({ url, apiKey, model, timeout, system, messages, tools }) {
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
    },
    body: JSON.stringify({
      model,
      messages: toOpenAI(system, messages),
      tools: tools.map((tool) => ({
        type: 'function',
        function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
      })),
    }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`Chat Completions returned HTTP ${res.status}.`);
  const response = await res.json();
  if (response.choices?.[0]?.message?.refusal) throw new RefusalError('The model declined this task.');
  return fromOpenAI(response);
}

function describeError(error) {
  if (error instanceof Anthropic.APIError && error.status) return `${error.status} ${error.message}`;
  return error?.message || String(error);
}

// Anthropic messages -> OpenAI chat messages. Thinking and server-tool blocks
// (web search results) have no equivalent and are dropped; their substance
// is already reflected in the text and tool calls around them.
export function toOpenAI(system, messages) {
  const out = [{ role: 'system', content: system }];
  for (const message of messages) {
    if (typeof message.content === 'string') {
      out.push({ role: message.role, content: message.content });
      continue;
    }
    if (message.role === 'assistant') {
      const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      const calls = message.content
        .filter((b) => b.type === 'tool_use')
        .map((b) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }));
      if (!text && !calls.length) continue;
      out.push({ role: 'assistant', content: text || null, ...(calls.length && { tool_calls: calls }) });
      continue;
    }
    for (const block of message.content) {
      if (block.type === 'tool_result') {
        out.push({ role: 'tool', tool_call_id: block.tool_use_id, content: resultText(block.content) });
      } else if (block.type === 'text') {
        out.push({ role: 'user', content: block.text });
      }
    }
  }
  return out;
}

function resultText(content) {
  if (typeof content === 'string') return content;
  return (content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
}

function parseToolArguments(args) {
  try {
    return typeof args === 'string' ? JSON.parse(args || '{}') : args ?? {};
  } catch {
    return { _unparseable_arguments: args };
  }
}

// OpenAI chat completion -> an assistant turn in Anthropic's shape.
export function fromOpenAI(completion) {
  const choice = completion.choices?.[0];
  if (!choice) throw new Error(`Local model returned no choices: ${JSON.stringify(completion).slice(0, 500)}`);
  const content = [];
  // Some local models put their reasoning inline in <think> tags; it isn't part of the answer.
  const text = (choice.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (text) content.push({ type: 'text', text });
  for (const [i, call] of (choice.message?.tool_calls ?? []).entries()) {
    content.push({
      type: 'tool_use', id: call.id || `call_${Date.now()}_${i}`,
      name: call.function.name, input: parseToolArguments(call.function.arguments),
    });
  }
  const hasCalls = content.some((b) => b.type === 'tool_use');
  const stop_reason = hasCalls ? 'tool_use' : choice.finish_reason === 'length' ? 'max_tokens' : 'end_turn';
  return { content, stop_reason };
}
