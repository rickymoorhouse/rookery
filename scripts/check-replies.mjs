// Offline pre-commit check. Import only the counting helpers, never the posting scripts.
import { execFileSync } from 'node:child_process';
import { MAX_LENGTH, weightedLength } from './lib/x.mjs';
import { statusLength } from './lib/mastodon.mjs';

const formats = {
  bluesky: {
    link: /^(?:https?:\/\/bsky\.app\/profile\/[^/?#]+\/post\/[^/?#]+(?:[/?#].*)?|at:\/\/[^/]+\/app\.bsky\.feed\.post\/[^/?#]+)$/,
    count: (text) => [...text].length,
    limit: 300,
  },
  x: {
    link: /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:\w+|i\/web)\/status\/\d+(?:[/?#].*)?$/,
    count: weightedLength,
    limit: MAX_LENGTH,
  },
  mastodon: {
    // The server resolves the post and author at posting time.
    link: /^https?:\/\/[^/?#]+\/[^?#]+/,
    count: statusLength,
    limit: 500,
  },
};

function field(front, key, fallback) {
  const lines = front.split('\n').filter((line) => line.startsWith(key + ':'));
  if (!lines.length && fallback !== undefined) return fallback;
  if (lines.length !== 1) throw new Error(`expected exactly one ${key} field`);
  return lines[0].slice(key.length + 1).trim();
}

function validate(source, platform) {
  // Match the posting scripts' delimiters and trim only the outside of the body.
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error('expected front matter between --- lines');
  const front = match[1];
  const text = match[2].trim();
  if (!text) throw new Error('missing reply body');
  if (!platform) {
    if (!/^[1-9]\d*$/.test(field(front, 'issue'))) throw new Error('expected a positive issue number');
    return;
  }

  const { link, count, limit } = formats[platform];
  const target = field(front, 'reply_to').replace(/^"([^"]+)"$/, '$1');
  if (/["\s]/.test(target) || !link.test(target) || !URL.canParse(target)) {
    throw new Error(`invalid ${platform} post link in reply_to`);
  }
  if (!['true', 'false'].includes(field(front, 'follow', 'false'))) {
    throw new Error('follow must be true or false');
  }
  const length = count(text);
  if (length > limit) throw new Error(`reply is ${length} characters (limit ${limit})`);
}

// Read the index twice: both the paths and the bytes must match the proposed commit,
// even when a file has unstaged edits. With rename detection off, destinations are adds.
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const staged = git('diff', '--cached', '--name-only', '-z', '--no-renames', '--diff-filter=AMT', '--', 'replies/*.md');
for (const file of staged.split('\0')) {
  const parts = file.split('/');
  if (!file || parts.length > 3 || parts.at(-1) === 'README.md') continue;
  const platform = parts.length === 3 ? parts[1] : '';
  if (platform && !Object.hasOwn(formats, platform)) continue;
  try {
    validate(git('cat-file', 'blob', ':' + file), platform);
  } catch (error) {
    console.error(`${file}: ${error.message}`);
    process.exitCode = 1;
  }
}
