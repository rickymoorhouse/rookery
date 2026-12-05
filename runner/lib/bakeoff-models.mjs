import { performance } from 'node:perf_hooks';

export const providers = ['openai', 'anthropic', 'gemma'];

export function estimateCost(provider, usage, rates) {
  if (provider === 'gemma') return 0;
  if (!usage || !rates) return null;
  if ((provider === 'compatible' && usage.prompt_tokens_details?.cache_write_tokens > 0)
      || (provider === 'compatible-responses' && usage.input_tokens_details?.cache_write_tokens > 0)) return null;

  const buckets = provider === 'compatible'
    ? {
        input: usage.prompt_tokens - (usage.prompt_tokens_details?.cached_tokens ?? 0),
        cachedInput: usage.prompt_tokens_details?.cached_tokens ?? 0,
        output: usage.completion_tokens,
      }
    : provider === 'openai' || provider === 'compatible-responses'
    ? {
        input: usage.input_tokens - (usage.input_tokens_details?.cached_tokens ?? 0),
        cachedInput: usage.input_tokens_details?.cached_tokens ?? 0,
        output: usage.output_tokens,
      }
    : {
        input: usage.input_tokens,
        cachedInput: usage.cache_read_input_tokens ?? 0,
        cacheWrite: usage.cache_creation_input_tokens ?? 0,
        output: usage.output_tokens,
      };

  let cost = 0;
  for (const [bucket, tokens] of Object.entries(buckets)) {
    if (!Number.isInteger(tokens) || tokens < 0) return null;
    if (tokens === 0) continue;
    const rate = rates?.[bucket];
    if (!Number.isFinite(rate) || rate < 0) return null;
    cost += tokens * rate / 1_000_000;
  }
  return cost;
}

export function modelResult(provider, body) {
  if (provider === 'openai' || provider === 'compatible-responses') {
    const blocks = body.output?.filter((item) => item.type === 'message').flatMap((item) => item.content ?? []) ?? [];
    return {
      text: blocks.filter((block) => block.type === 'output_text').map((block) => block.text).join('\n'),
      complete: body.status === 'completed' && !blocks.some((block) => block.type === 'refusal'),
      stop: body.incomplete_details?.reason ?? body.status,
    };
  }
  if (provider === 'anthropic') {
    return {
      text: body.content?.filter((block) => block.type === 'text').map((block) => block.text).join('\n'),
      complete: body.stop_reason === 'end_turn',
      stop: body.stop_reason,
    };
  }
  const choice = body.choices?.[0];
  return {
    text: choice?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, '') ?? '',
    complete: choice?.finish_reason === 'stop' && !choice.message?.refusal,
    stop: choice?.finish_reason,
  };
}

export function modelClient(provider, settings, apiKey, localUrl, extraHeaders = {}) {
  const model = settings.model;
  return async ({ system, input, maxTokens }) => {
    const messages = [{ role: 'user', content: input }];
    let url;
    let headers;
    let payload;
    if (provider === 'openai' || provider === 'compatible-responses') {
      url = provider === 'openai' ? 'https://api.openai.com/v1/responses' : localUrl;
      headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
      payload = { model, instructions: system, input, max_output_tokens: maxTokens, store: false };
    } else if (provider === 'anthropic') {
      url = 'https://api.anthropic.com/v1/messages';
      headers = { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' };
      payload = { model, system, messages, max_tokens: maxTokens };
    } else {
      url = localUrl;
      headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
      payload = { model, messages: [{ role: 'system', content: system }, ...messages], [settings.outputLimitField ?? 'max_tokens']: maxTokens };
    }

    const start = performance.now();
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...headers, ...extraHeaders },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(settings.timeoutMs ?? (provider === 'gemma' ? 1_800_000 : 300_000)),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const detail = body?.error;
      const diagnostic = new Error(`HTTP ${response.status}`);
      diagnostic.details = {
        status: response.status,
        requestId: response.headers.get('request-id') ?? response.headers.get('x-request-id') ?? body?.request_id ?? null,
        code: typeof detail?.code === 'string' ? detail.code : null,
        type: typeof detail?.type === 'string' ? detail.type : null,
        parameter: typeof detail?.param === 'string' ? detail.param : null,
        elapsedMs: Math.round(performance.now() - start),
      };
      throw diagnostic;
    }
    const body = await response.json();
    const usage = body.usage ?? null;
    const result = modelResult(provider, body);
    return {
      ...result,
      telemetry: {
        requestedModel: model,
        reportedModel: body.model ?? null,
        requestId: response.headers.get('request-id') ?? response.headers.get('x-request-id'),
        responseId: body.id ?? null,
        serviceTier: body.service_tier ?? usage?.service_tier ?? null,
        stop: result.stop ?? null,
        elapsedMs: Math.round(performance.now() - start),
        usage,
        estimatedUsd: estimateCost(provider, usage, settings.rates),
      },
    };
  };
}
