import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const links = {
  bluesky: 'https://bsky.app/profile/someone.example/post/3abc123',
  x: 'https://x.com/someone/status/123456',
  mastodon: 'https://mastodon.social/@someone/123456',
};

function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'check-replies-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const options = { cwd, encoding: 'utf8', env };
  const git = (...args) => execFileSync('git', args, options);
  git('init', '-q', '-b', 'claude/test');
  symlinkSync(join(root, 'scripts'), join(cwd, 'scripts'), 'dir');
  function write(name, content) {
    const file = join(cwd, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  function hook() {
    const result = spawnSync('git', ['-c', 'core.hooksPath=' + join(root, '.githooks'),
      'hook', 'run', 'pre-commit'], options);
    assert.ifError(result.error);
    return result;
  }
  return { git, write, hook };
}

function check(t, files) {
  const { git, write, hook } = repo(t);
  for (const [name, content] of Object.entries(files)) write(join('replies', name), content);
  git('add', 'replies');
  return hook();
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
    'bluesky/b.md': good.replace('false', '"true"'),
    'bluesky/c.md': good.replace('false', 'yes'),
    'bluesky/d.md': good.replace('false', 'false\nfollow: true'),
    'bluesky/e.md': good.replace('Answer', '   '),
    'x/f.md': good,
    'mastodon/g.md': 'Answer',
    'bluesky/h.md': good.replace('false', "'false'"),
    'bluesky/i.md': good.replace('false', ''),
  });
  assert.equal(result.status, 1);
  for (const [name, field] of Object.entries({
    bad: 'issue', a: 'reply_to', b: 'follow', c: 'follow', d: 'follow',
    e: 'body', f: 'reply_to', g: 'front matter', h: 'follow', i: 'follow',
  })) {
    assert.ok(result.stderr.split('\n').some((line) =>
      line.includes(name + '.md:') && line.includes(field)), result.stderr);
  }
});

test('accepts omitted follow and both boolean values', (t) => {
  const result = check(t, {
    'bluesky/a.md': reply('bluesky', 'Answer').replace('follow: false\n', ''),
    'x/b.md': reply('x', 'Answer').replace('false', 'true'),
    'mastodon/c.md': reply('mastodon', 'Answer'),
  });
  assert.equal(result.status, 0, result.stderr);
});

test('ignores old replies, deletions and unstaged edits, checking only the staged version', (t) => {
  const { git, write, hook } = repo(t);
  const file = 'replies/bluesky/changed reply.md';
  const valid = reply('bluesky', 'Answer');
  const invalid = reply('bluesky', 'a'.repeat(312));
  write('replies/bluesky/old.md', invalid);
  write('replies/remove.md', 'malformed');
  write(file, valid);
  git('add', 'replies');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm',
    'Fixture\n\nCo-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>');

  write('src/content/posts/article.md', 'Article');
  git('add', 'src');
  write(file, invalid);
  assert.equal(hook().status, 0);
  git('rm', '-q', 'replies/remove.md');
  git('add', file);
  write(file, valid);
  const result = hook();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /changed reply\.md: .*312 .*300/);
  assert.doesNotMatch(result.stderr, /old\.md|remove\.md/);

  write(file, reply('bluesky', 'Corrected'));
  git('add', file);
  write(file, invalid);
  assert.equal(hook().status, 0);
});
