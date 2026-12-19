import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const edge = 'http://127.0.0.1:31800';
const localPrefix = '/api/deck/local/';

export function sameOrigin(headers) {
  const host = headers.host;
  return (host === '127.0.0.1:4173' || host === 'localhost:4173') &&
    headers['sec-fetch-site'] === 'same-origin' &&
    (!headers.origin || headers.origin === 'http://' + host);
}

const relayRoute = /^\/api\/engineer\/relay\/v1\/routes\/[a-zA-Z0-9_-]{1,128}\/nodes\/[a-zA-Z0-9_-]{1,128}\/runtimes\/[a-zA-Z0-9_-]{1,128}$/;

export const proxy = {
  '^/api/code/v1/workspaces/[A-Za-z0-9_-]{1,128}/sessions/[A-Za-z0-9_-]{1,191}/runs(?:/[A-Za-z0-9_-]{1,191}/steer)?$': {
    target: edge,
    changeOrigin: true,
    bypass(req) {
      const h = req.headers;
      if (!sameOrigin(h) || h.origin !== 'http://' + h.host || req.method !== 'POST' ||
          h.cookie || h['content-type'] !== 'application/json' || !h.authorization?.startsWith('Bearer ') ||
          !/^code-msg_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(h['idempotency-key']) ||
          !/^[1-9][0-9]*$/.test(h['content-length'])) return false;
      req.headers = {
        authorization: h.authorization,
        'content-type': h['content-type'],
        'content-length': h['content-length'],
        'idempotency-key': h['idempotency-key'],
        accept: 'application/json',
        origin: edge,
      };
    },
  },
  '^/api/engineer/relay/': {
    target: 'http://127.0.0.1:31910',
    changeOrigin: true,
    bypass(req) {
      const h = req.headers;
      if (!sameOrigin(h) || h.origin !== 'http://' + h.host || req.method !== 'POST' ||
          !relayRoute.test(req.url) || h.cookie || h['content-type'] !== 'application/octet-stream' ||
          !h.authorization?.startsWith('Bearer ') || !h.dpop || !/^[1-9]\d*$/.test(h['content-length'])) return false;
      req.url = req.url.slice('/api/engineer/relay'.length);
      req.headers = {
        authorization: h.authorization,
        dpop: h.dpop,
        'content-type': h['content-type'],
        'content-length': h['content-length'],
        accept: 'application/x-ndjson',
      };
    },
  },
  '^/api/plugins-management/v1/catalog[?]approved_only=true$': {
    target: edge,
    changeOrigin: true,
    bypass(req) {
      const h = req.headers;
      if (!sameOrigin(h) || req.method !== 'GET' || h.cookie || !h.authorization?.startsWith('Bearer ')) return false;
      req.headers = { authorization: h.authorization, accept: 'application/json', origin: edge };
    },
  },
  '^/api/(auth/|plugins/v1/auth/(callback[?]|code/exchange$)|code/v1/(auth/|workspaces/[A-Za-z0-9_-]{1,128}/connection$|execution-placement(?:/[A-Za-z0-9_-]{1,128})?$))': {
    target: edge,
    changeOrigin: true,
    bypass(req) {
      if (!sameOrigin(req.headers)) return false;
      req.headers.origin = edge;
      delete req.headers.referer;
    },
    configure(server) {
      server.on('proxyRes', (res) => {
        if (['code', 'plugins'].some(service => res.headers.location?.startsWith(edge + '/api/' + service + '/v1/auth/callback?')))
          res.headers.location = res.headers.location.slice(edge.length);
      });
    },
  },
};

export function localPath(method, url) {
  if (!url.startsWith(localPrefix)) return;
  const path = url.slice(localPrefix.length);
  const allowed = method === 'GET'
    ? /^(agents|agents\/(codex|claude)\/models|projects\/picked|tasks\/task-[0-9a-f-]{36}(\/events\/\d+)?)$/
    : method === 'POST'
      ? /^(projects\/(default|files)|history|personal-rules|claude-permissions|subagents|review-rules|skills|skill-packages|tasks|tasks\/task-[0-9a-f-]{36}\/(approval|cancel))$/
      : null;
  return allowed?.test(path) ? '/v1/web/' + path : undefined;
}

// Only the loopback preview process reads the local token. Code separately
// verifies the browser's Control identity against its active device grant.
export async function localBridge(req, res, next) {
  if (!req.url.startsWith(localPrefix)) return next();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, error) => {
    res.statusCode = status;
    res.end(JSON.stringify({ error }));
  };
  const path = localPath(req.method, req.url);
  if (!sameOrigin(req.headers) || !path || !req.headers.authorization?.startsWith('Bearer ') ||
      (req.method === 'POST' && req.headers['content-type'] !== 'application/json'))
    return fail(403, '本机请求未获授权');
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) return fail(413, '请求内容过大');
      chunks.push(chunk);
    }
    const dir = join(homedir(), '.praxis-local');
    const lock = JSON.parse(await readFile(join(dir, 'local-service.lock.json'), 'utf8'));
    if (!Number.isInteger(lock.port) || lock.port < 1 || lock.port > 65535 ||
        lock.endpoint !== 'http://127.0.0.1:' + lock.port) throw Error();
    const token = (await readFile(join(dir, 'local-service.token'), 'utf8')).trim();
    if (!token) throw Error();
    const result = await fetch(lock.endpoint + path, {
      method: req.method, redirect: 'error',
      headers: {
        authorization: 'Bearer ' + token,
        'x-praxis-control': req.headers.authorization,
        'content-type': 'application/json',
      },
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    });
    const json = await result.json();
    res.statusCode = result.status;
    res.end(JSON.stringify(json));
  } catch {
    fail(503, '未连接本机 Praxis Code，请先在桌面端登录同一企业账号');
  }
}
