import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectParallel, researchWithParallel } from '../lib/parallel-research.mjs';

test('Parallel MCP uses a session and parses streamed tool results', async () => {
  const requests = [];
  const fetcher = async (url, request) => {
    const body = JSON.parse(request.body);
    requests.push({ url, headers: request.headers, body });
    if (body.method === 'initialize') {
      return Response.json({ id: body.id, result: { protocolVersion: '2025-06-18' } }, {
        headers: { 'Mcp-Session-Id': 'test-session' },
      });
    }
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
    return new Response(`data: ${JSON.stringify({ id: body.id, result: { content: [{ type: 'text', text: 'evidence' }] } })}\n\n`, {
      headers: { 'Content-Type': 'text/event-stream' },
    });
  };
  const tool = await connectParallel('test-key', fetcher);
  assert.equal((await tool('web_search', { objective: 'Primary evidence' })).content[0].text, 'evidence');
  assert.deepEqual(requests.map(({ body }) => body.method), ['initialize', 'notifications/initialized', 'tools/call']);
  assert.equal(requests[2].headers['Mcp-Session-Id'], 'test-session');
  assert.equal(requests[2].headers['MCP-Protocol-Version'], '2025-06-18');
  assert.equal(requests[2].headers.Authorization, 'Bearer test-key');
});

test('research passes search and fetch evidence to the same entrant and records usage', async () => {
  const stages = [];
  const events = [];
  const actions = [
    '{"tool":"web_search","objective":"Find a standard","search_queries":["example standard"]}',
    '{"tool":"web_fetch","urls":["https://example.com/standard"]}',
    '{"tool":"done"}',
  ];
  const notes = await researchWithParallel({
    context: 'Shared source pack',
    call: async (stage, input) => {
      stages.push(stage);
      if (stage !== 'research') return actions.shift();
      assert.match(input, /Shared source pack/);
      assert.match(input, /Verified text/);
      return 'Final notes';
    },
    connect: async () => async (name) => ({
      content: [{ type: 'text', text: name === 'web_search' ? 'https://example.com/standard' : 'Verified text' }],
      _meta: { 'parallel/usage': [{ count: 1, cost_usd: 0.01 }] },
    }),
    record: async (entry) => events.push(entry),
  });
  assert.equal(notes, 'Final notes');
  assert.deepEqual(stages, ['research-action-1', 'research-action-2', 'research-action-3', 'research']);
  assert.deepEqual(events.map(({ name }) => name), ['web_search', 'web_fetch']);
  assert.equal(events[0].result._meta['parallel/usage'][0].cost_usd, 0.01);
});

test('invalid actions consume the attempt budget without making requests', async () => {
  let attempts = 0;
  await researchWithParallel({
    context: 'Shared source pack',
    call: async (stage) => {
      if (stage === 'research') return 'Notes';
      attempts++;
      return '{"tool":"web_fetch","urls":["https://example.com/unsupplied"]}';
    },
    connect: async () => assert.fail('Unexpected network call'),
    record: async () => assert.fail('Unexpected tool result'),
  });
  assert.equal(attempts, 3);
});
