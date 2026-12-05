// Settings come from the environment, optionally loaded from runner/.env (or the
// file named by ROOK_ENV_FILE). Variables already set in the environment win.

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || line.trimStart().startsWith('#')) continue;
    let value = match[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

// The runner's clone must not sit inside another TypeScript project
// (such as your own checkout of the blog): the site build picks up the outer
// tsconfig.json, can't resolve astro/tsconfigs/strict from there, and fails.
// Returns the enclosing project's config file, or null.
export function enclosingProject(home) {
  for (let dir = resolve(home); ; ) {
    for (const file of ['tsconfig.json', 'jsconfig.json']) {
      if (existsSync(join(dir, file))) return join(dir, file);
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function loadConfig() {
  loadEnvFile(process.env.ROOK_ENV_FILE || join(here, '..', '.env'));
  const env = process.env;
  const defaults = JSON.parse(readFileSync(join(here, '..', 'models.defaults.json'), 'utf8'));
  const modelMode = env.ROOK_MODEL_MODE || 'direct';
  if (!['direct', 'gateway'].includes(modelMode)) {
    throw new Error('ROOK_MODEL_MODE must be direct or gateway.');
  }
  const models = defaults[modelMode];
  let gateway;
  if (modelMode === 'gateway') {
    const baseUrl = URL.canParse(env.ROOK_GATEWAY_BASE_URL ?? '') && new URL(env.ROOK_GATEWAY_BASE_URL);
    if (!baseUrl || !['http:', 'https:'].includes(baseUrl.protocol)
        || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
      throw new Error('Set ROOK_GATEWAY_BASE_URL to the gateway HTTP(S) API base URL.');
    }
    const timeoutMs = Number(env.ROOK_GATEWAY_TIMEOUT_MS || models.timeoutMs);
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) {
      throw new Error('ROOK_GATEWAY_TIMEOUT_MS must be a positive timeout in milliseconds (up to 2147483647).');
    }
    gateway = {
      baseUrl: baseUrl.href.replace(/\/+$/, ''),
      apiKey: env.ROOK_GATEWAY_API_KEY || '',
      timeoutMs,
    };
  }
  const home = resolve((env.ROOK_HOME || join(homedir(), '.rookery-runner')).replace(/^~(?=\/|$)/, homedir()));
  return {
    postWorkflow: env.ROOK_POST_WORKFLOW || 'classic',
    gateway,
    model: env.ROOK_MODEL || models.agent,
    postModel: env.ROOK_POST_MODEL || models.post,
    reviewModel: env.ROOK_REVIEW_MODEL || models.review,
    parallelApiKey: env.PARALLEL_API_KEY || '',
    openaiApiKey: env.OPENAI_API_KEY || '',
    anthropicApiKey: env.ANTHROPIC_API_KEY || '',
    effort: env.ROOK_EFFORT || defaults.direct.effort,
    localBaseUrl: (env.ROOK_LOCAL_BASE_URL || defaults.direct.fallback.baseUrl).replace(/\/+$/, ''),
    localModel: env.ROOK_LOCAL_MODEL ?? defaults.direct.fallback.model,
    localApiKey: env.ROOK_LOCAL_API_KEY || '',
    localTimeoutMs: Number(env.ROOK_LOCAL_TIMEOUT_MS || defaults.direct.fallback.timeoutMs),
    // GitHub, as Rook.
    githubToken: env.ROOK_GITHUB_TOKEN || '',
    repo: env.ROOK_REPO || 'rickymoorhouse/rookery',
    // Where the runner keeps its own clone and logs, away from your working copy.
    home,
    workdir: join(home, 'repo'),
    logDir: join(home, 'logs'),
    maxTurns: Number(env.ROOK_MAX_TURNS || 80),
  };
}
