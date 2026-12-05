import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../lib/config.mjs';
import { editorialTextCall, Models, postWriter } from '../lib/models.mjs';

test('gateway mode sends classic and editorial calls to the NAS with the gateway key', async (t) => {
  const overrides = {
    ROOK_ENV_FILE: '/dev/null',
    ROOK_MODEL_MODE: 'gateway',
    ROOK_GATEWAY_BASE_URL: 'http://nas.example:8080/openai/',
    ROOK_GATEWAY_API_KEY: 'virtual-key',
    ROOK_MODEL: 'anthropic/classic',
    ROOK_POST_MODEL: 'openai/writer',
    ROOK_REVIEW_MODEL: 'anthropic/reviewer',
    ANTHROPIC_API_KEY: 'direct-anthropic',
    OPENAI_API_KEY: 'direct-openai',
  };
  const original = Object.fromEntries(Object.keys(overrides).map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  assert.throws(() => {
    Object.assign(process.env, overrides, { ROOK_GATEWAY_BASE_URL: '' });
    loadConfig();
  }, /ROOK_GATEWAY_BASE_URL/);
  Object.assign(process.env, overrides);
  const config = loadConfig();

  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'Done' } }] });
  });

  const agent = new Models(config, () => {});
  const turn = { system: 'Guide', messages: [{ role: 'user', content: 'Draft' }], tools: [] };
  const input = { system: 'Guide', input: 'Draft', maxTokens: 100 };
  await agent.turn(turn);
  await postWriter(config).turn(turn);
  assert.equal(await editorialTextCall(config, 'review')(input), 'Done');
  assert.equal(await editorialTextCall(config, 'revise')(input), 'Done');

  assert.equal(agent.describe(), 'anthropic/classic (gateway)');
  assert.deepEqual(requests.map(({ body }) => body.model), [
    'anthropic/classic', 'openai/writer', 'anthropic/reviewer', 'openai/writer',
  ]);
  for (const { url, headers } of requests) {
    assert.equal(url, 'http://nas.example:8080/openai/chat/completions');
    assert.equal(headers.Authorization, 'Bearer virtual-key');
  }
});
