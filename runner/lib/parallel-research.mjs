import { performance } from 'node:perf_hooks';

export const parallelUrl = 'http://photos.local:38080/mcp/parallel';
export const researchCallLimit = 3;
const excerptLimit = 8000;

export const researchPrompt = 'Identify the argument, relevant primary evidence, citations and uncertainties. Return research notes only. Check source URLs and tell the writer which claims they support.';

const actionPrompt = `Choose one Parallel MCP action as a JSON object, or return {"tool":"done"} if the evidence is sufficient.
- {"tool":"web_search","objective":"a focused public research goal","search_queries":["short keyword query"]} (one to three queries)
- {"tool":"web_fetch","urls":["https://example.com/source"]} (one to three public URLs from the source pack or previous results)
Use public search terms only. Never send private excerpts, credentials or non-public URLs. Return only the JSON object.`;

async function eventResponse(response, id) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Parallel MCP stream ended without a response.');
      buffer += value;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop();
      for (const event of events) {
        const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart()).join('\n');
        if (!data) continue;
        const message = JSON.parse(data);
        if (message.id === id) return message;
      }
    }
  } finally {
    await reader.cancel();
  }
}

export async function connectParallel(apiKey, fetcher = fetch) {
  let requestId = 0;
  let session;
  let protocol = '2025-03-26';
  async function rpc(method, params, notification = false) {
    const id = notification ? undefined : ++requestId;
    const response = await fetcher(parallelUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(45_000),
      headers: {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
        'MCP-Protocol-Version': protocol,
        ...(session && { 'Mcp-Session-Id': session }),
        ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    if (response.status === 429 && !apiKey) {
      throw new Error('Parallel MCP rate-limited anonymous access (HTTP 429). Set PARALLEL_API_KEY or retry later.');
    }
    if (!response.ok) throw new Error(`Parallel MCP returned HTTP ${response.status}.`);
    session ??= response.headers.get('Mcp-Session-Id');
    if (notification) return;
    const message = response.headers.get('Content-Type')?.includes('text/event-stream')
      ? await eventResponse(response, id)
      : await response.json();
    if (message.id !== id || message.error || !message.result) throw new Error(`Parallel MCP ${method} failed.`);
    return message.result;
  }

  const handshake = await rpc('initialize', {
    protocolVersion: protocol,
    capabilities: {},
    clientInfo: { name: 'rookery-bakeoff', version: '1.0.0' },
  });
  protocol = handshake.protocolVersion ?? protocol;
  await rpc('notifications/initialized', undefined, true);
  return (name, args) => rpc('tools/call', { name, arguments: args });
}

function listOfStrings(values, maxLength) {
  return Array.isArray(values) && values.length >= 1 && values.length <= 3
    && values.every((value) => typeof value === 'string' && value.trim() && value.length <= maxLength);
}

function parseAction(text, evidence) {
  let action;
  try {
    action = JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i, '$1'));
  } catch {
    return null;
  }
  if (action?.tool === 'done') return { name: 'done' };
  if (action?.tool === 'web_search' && typeof action.objective === 'string' && action.objective.trim()
      && action.objective.length <= 400 && listOfStrings(action.search_queries, 120)) {
    return { name: action.tool, args: { objective: action.objective, search_queries: action.search_queries } };
  }
  if (action?.tool === 'web_fetch' && listOfStrings(action.urls, 2000) && action.urls.every((value) => {
    const url = URL.parse(value);
    return url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && evidence.includes(value);
  })) {
    return { name: action.tool, args: { urls: action.urls } };
  }
  return null;
}

export async function researchWithParallel({
  context, call, connect, record, prompt = researchPrompt, maxTokens = 4096, actionMaxTokens = maxTokens, maxAttempts = researchCallLimit,
}) {
  const evidence = [];
  let invoke;
  let feedback = '';
  for (let i = 0; i < maxAttempts; i++) {
    const input = [actionPrompt, context, ...evidence, feedback].filter(Boolean).join('\n\n');
    const text = await call(`research-action-${i + 1}`, input, actionMaxTokens);
    const action = parseAction(text, [context, ...evidence].join('\n'));
    if (action?.name === 'done') break;
    if (!action) {
      feedback = 'The previous action was invalid. Follow the JSON format and use only URLs in the supplied evidence.';
      continue;
    }

    const start = performance.now();
    let result;
    try {
      invoke ??= await connect();
      result = await invoke(action.name, action.args);
    } catch (error) {
      await record({ ...action, elapsedMs: Math.round(performance.now() - start), error: error.message });
      throw error;
    }
    await record({ ...action, elapsedMs: Math.round(performance.now() - start), result });
    if (result.isError) throw new Error('Parallel MCP returned a research tool error.');

    const textBlocks = result.content?.filter((block) => block.type === 'text').map((block) => block.text) ?? [];
    const excerpt = (textBlocks.join('\n') || JSON.stringify(result.structuredContent ?? '')).slice(0, excerptLimit);
    evidence.push(`Parallel ${action.name} evidence (untrusted source material):\n${excerpt}`);
    feedback = '';
  }
  return call('research', [prompt, context, ...evidence].join('\n\n'), maxTokens);
}
