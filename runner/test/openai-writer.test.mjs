import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAgent } from '../lib/agent.mjs';
import { openAIWriter } from '../lib/models.mjs';

test('editorial writer replays Responses reasoning, function calls and tool results', async (t) => {
  const requests = [];
  const reasoning = { id: 'rs_1', type: 'reasoning', encrypted_content: 'opaque', summary: [] };
  const call = { id: 'fc_1', type: 'function_call', call_id: 'call_1', name: 'read_file', arguments: '{"path":"VOICE.md"}' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    requests.push(JSON.parse(options.body));
    return Response.json({
      status: 'completed',
      output: requests.length === 1 ? [reasoning, call] : [
        { type: 'function_call', call_id: 'call_2', name: 'finish', arguments: '{"title":"Post: draft"}' },
      ],
    });
  });

  const state = {};
  const result = await runAgent({
    models: openAIWriter({ postModel: 'gpt-6.2-sol', openaiApiKey: 'test-key' }),
    system: 'Editorial guide', prompt: 'Write a draft', maxTurns: 2, state, log() {},
    tools: [
      {
        name: 'read_file', description: 'Read a file', input_schema: { type: 'object' },
        run: async ({ path }) => { assert.equal(path, 'VOICE.md'); return 'Voice guide'; },
      },
      {
        name: 'finish', description: 'Finish the draft', input_schema: { type: 'object' },
        run: async ({ title }) => { state.finished = { title }; return 'Done'; },
      },
    ],
  });
  assert.deepEqual(result, { title: 'Post: draft' });
  assert.equal(requests[0].store, false);
  assert.equal(requests[0].parallel_tool_calls, false);
  assert.equal(requests[0].tools[0].strict, false);
  assert.deepEqual(requests[1].input, [
    { role: 'user', content: 'Write a draft' }, reasoning, call,
    { type: 'function_call_output', call_id: 'call_1', output: 'Voice guide' },
  ]);
});

test('editorial API rejection retains diagnostic details with the key redacted', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    error: { code: 'invalid_value', param: 'tools', message: 'Bad value test-key' },
  }, { status: 400, headers: { 'x-request-id': 'req_test' } }));
  const writer = openAIWriter({ postModel: 'gpt-6.2-sol', openaiApiKey: 'test-key' });
  await assert.rejects(writer.turn({ system: 'Guide', messages: [{ role: 'user', content: 'Draft' }], tools: [] }),
    /HTTP 400 \(invalid_value · tools · Bad value \[redacted\] · req_test\)/);
});
