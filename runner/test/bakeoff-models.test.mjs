import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateCost, modelClient, modelResult } from '../lib/bakeoff-models.mjs';

test('OpenAI cached input is billed once and reasoning is included in output', () => {
  const usage = {
    input_tokens: 1_000_000,
    input_tokens_details: { cached_tokens: 500_000 },
    output_tokens: 1_000_000,
    output_tokens_details: { reasoning_tokens: 500_000 },
  };
  assert.equal(estimateCost('openai', usage, { input: 4, cachedInput: 2, output: 8 }), 11);
});

test('Anthropic cache reads and writes are separate from input tokens', () => {
  const usage = {
    input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000,
    cache_creation_input_tokens: 1_000_000, output_tokens: 1_000_000,
  };
  assert.equal(estimateCost('anthropic', usage, { input: 4, cachedInput: 1, cacheWrite: 5, output: 8 }), 18);
  assert.equal(estimateCost('anthropic', usage, { input: 4, cachedInput: 1, output: 8 }), null);
  assert.equal(estimateCost('openai', null, {}), null);
  assert.equal(estimateCost('gemma', null, {}), 0);
});

test('response extraction excludes reasoning and rejects incomplete results', () => {
  const openai = {
    status: 'completed',
    output: [
      { type: 'reasoning', content: [{ type: 'output_text', text: 'private' }] },
      { type: 'message', content: [{ type: 'output_text', text: 'article' }] },
    ],
  };
  assert.deepEqual(modelResult('openai', openai), { text: 'article', complete: true, stop: 'completed' });
  assert.equal(modelResult('openai', { ...openai, status: 'incomplete' }).complete, false);
  assert.equal(modelResult('anthropic', { stop_reason: 'refusal', content: [] }).complete, false);
  const gemma = { choices: [{ finish_reason: 'stop', message: { content: '<think>private</think>article' } }] };
  assert.equal(modelResult('gemma', gemma).text, 'article');
});

test('OpenAI adapter makes a standalone Responses request and records usage', async (t) => {
  const usage = { input_tokens: 20, output_tokens: 5 };
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    status: 'completed',
    model: 'pinned-model',
    usage,
    output: [{ type: 'message', content: [{ type: 'output_text', text: 'article' }] }],
  }), { headers: { 'x-request-id': 'test-request' } }));
  const invoke = modelClient('openai', {
    model: 'pinned-model', rates: { input: 2, cachedInput: 1, output: 4 },
  }, 'test-key');
  const result = await invoke({ system: 'editorial instructions', input: 'source pack', maxTokens: 100 });
  const [url, request] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.deepEqual(JSON.parse(request.body), {
    model: 'pinned-model',
    instructions: 'editorial instructions',
    input: 'source pack',
    max_output_tokens: 100,
    store: false,
  });
  assert.deepEqual(result.telemetry.usage, usage);
  assert.equal(result.telemetry.requestId, 'test-request');
});

test('failed model calls retain private diagnostic fields without the raw message', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    error: { code: 'model_not_found', type: 'invalid_request_error', param: 'model', message: 'raw message' },
  }, { status: 404, headers: { 'x-request-id': 'failed-request' } }));
  const invoke = modelClient('openai', { model: 'pinned-model' }, 'test-key');
  await assert.rejects(invoke({ system: 'guide', input: 'pack', maxTokens: 100 }), (error) => {
    assert.equal(error.message, 'HTTP 404');
    assert.equal(error.details.requestId, 'failed-request');
    assert.equal(error.details.code, 'model_not_found');
    assert.equal(error.details.parameter, 'model');
    assert.equal(error.details.message, undefined);
    return true;
  });
});

test('compatible models use their endpoint, API format and session header', async (t) => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options, body: JSON.parse(options.body) });
    return Response.json(url.endsWith('responses') ? {
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'notes' }] }],
    } : {
      choices: [{ finish_reason: 'stop', message: { content: 'notes' } }],
      usage: { prompt_tokens: 20, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 10 } },
    });
  });
  const rates = { input: 2, cachedInput: 1, output: 4 };
  const input = { system: 'guide', input: 'pack', maxTokens: 100 };
  const chat = modelClient('compatible', { model: 'extra', rates, outputLimitField: 'max_completion_tokens' },
    'test-key', 'https://example.test/v1/chat/completions', { 'x-opencode-session': 'ses_test' });
  const chatResult = await chat(input);
  assert.ok(Math.abs(chatResult.telemetry.estimatedUsd - 0.00005) < 1e-12);
  assert.equal(requests[0].body.max_completion_tokens, 100);
  assert.equal(requests[0].options.headers['x-opencode-session'], 'ses_test');
  const responses = modelClient('compatible-responses', { model: 'extra' }, 'test-key', 'https://example.test/v1/responses');
  const result = await responses(input);
  assert.equal(result.text, 'notes');
  assert.equal(result.telemetry.estimatedUsd, null);
  assert.equal(requests[1].body.store, false);
  assert.deepEqual(requests.map(({ url }) => url), ['https://example.test/v1/chat/completions', 'https://example.test/v1/responses']);
});
