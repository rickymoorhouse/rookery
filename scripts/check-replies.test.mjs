import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-replies.mjs', import.meta.url));
const links = {
  bluesky: 'https://bsky.app/profile/someone.example/post/3abc123',
  x: 'https://x.com/someone/status/123456',
  mastodon: 'https://mastodon.social/@someone/123456',
};

function check(t, files) {
  const cwd = mkdtempSync(join(tmpdir(), 'check-replies-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = join(cwd, 'replies', name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const result = spawnSync(process.execPath, [checker], { cwd, encoding: 'utf8', env: {} });
  assert.ifError(result.error);
  return result;
}

const reply = (platform, text) => `---\nreply_to: "${links[platform]}"\nfollow: false\n---\n\n${text}\n`;
const url = 'https://example.org/longer-than-twenty-three-characters';

test('accepts the exact limits with Unicode, links and surrounding whitespace', (t) => {
  const result = check(t, {
    'README.md': 'Documentation',
    '12-answer.md': '---\nissue: 12\n---\nAnswer',
    'bluesky/a.md': reply('bluesky', '🐦'.repeat(300)),
    'x/a.md': reply('x', '界'.repeat(128) + ' ' + url),
    'mastodon/a.md': reply('mastodon', 'a'.repeat(476) + ' ' + url),
  });
  assert.equal(result.status, 0, result.stderr);
});

test('reports every over-limit file, counting short links as 23 only on X and Mastodon', (t) => {
  const result = check(t, {
    'bluesky/a.md': reply('bluesky', 'a'.repeat(300 - url.length) + ' ' + url),
    'x/a.md': reply('x', 'a'.repeat(257) + ' https://x.co'),
    'mastodon/a.md': reply('mastodon', 'a'.repeat(477) + ' https://x.co'),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bluesky\/a.md: .*301 .*300/);
  assert.match(result.stderr, /x\/a.md: .*281 .*280/);
  assert.match(result.stderr, /mastodon\/a.md: .*501 .*500/);
});

test('rejects missing, malformed and duplicate fields and empty replies', (t) => {
  const good = reply('bluesky', 'Answer');
  const result = check(t, {
    'bad.md': '---\nissue: zero\n---\nAnswer',
    'bluesky/a.md': good.replace('reply_to:', 'url:'),
    'bluesky/b.md': good.replace('follow:', 'other:'),
    'bluesky/c.md': good.replace('false', 'yes'),
    'bluesky/d.md': good.replace('false', 'false\nfollow: true'),
    'bluesky/e.md': good.replace('Answer', '   '),
    'x/f.md': good,
    'mastodon/g.md': 'Answer',
  });
  assert.equal(result.status, 1);
  for (const [name, field] of Object.entries({
    bad: 'issue', a: 'reply_to', b: 'follow', c: 'follow', d: 'follow',
    e: 'body', f: 'reply_to', g: 'front matter',
  })) {
    assert.ok(result.stderr.split('\n').some((line) =>
      line.includes(name + '.md:') && line.includes(field)), result.stderr);
  }
});
