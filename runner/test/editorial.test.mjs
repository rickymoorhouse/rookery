import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectIdea, markIdeaWritten, reviewPost } from '../lib/editorial.mjs';

test('idea selection prioritises a marked pending idea and preserves future ideas', () => {
  const backlog = '- ~~Old~~\n- [x] Done\n- Published\n- First pending\n- [ ] [next] Priority\n';
  const idea = selectIdea(backlog, [{ title: 'published' }]);
  assert.equal(idea.text, 'Priority');
  assert.equal(selectIdea(backlog.replace('[next] ', ''), [{ title: 'Published' }]).text, 'First pending');
  assert.match(markIdeaWritten(backlog + '- Future\n', idea, '2026-12-10'), /- ~~Priority~~ \(2026-12-10\)\n- Future/);
  assert.equal(selectIdea('- ~~Old~~\n- [x] Done', []), undefined);
});

test('editorial review passes evidence and applies exactly one revision', async () => {
  let revisions = 0;
  const result = await reviewPost({
    idea: 'Idea', draft: 'Draft', description: 'Original', voice: 'Voice',
    evidence: ['Original source excerpt'], log() {},
    review: async ({ input }) => {
      assert.deepEqual(JSON.parse(input).evidence, ['Original source excerpt']);
      return 'Check the claim.';
    },
    revise: async ({ input }) => {
      revisions++;
      assert.equal(JSON.parse(input).findings, 'Check the claim.');
      return JSON.stringify({ markdown: 'Revised', description: 'Updated', unresolved: 'Confirm the source.' });
    },
    apply: async (markdown) => assert.equal(markdown, 'Revised'),
  });
  assert.equal(revisions, 1);
  assert.deepEqual(result, { description: 'Updated', reviewNote: 'Confirm the source.' });
});

test('editorial validation failure retains the initial description and findings', async () => {
  const result = await reviewPost({
    idea: 'Idea', draft: 'Draft', description: 'Original', voice: 'Voice', evidence: [], log() {},
    review: async () => 'Check this citation.',
    revise: async () => JSON.stringify({ markdown: 'Broken', description: 'Updated', unresolved: '' }),
    apply: async () => { throw new Error('Build failed'); },
  });
  assert.equal(result.description, 'Original');
  assert.match(result.reviewNote, /Check this citation/);
});
