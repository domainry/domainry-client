import type { WorkspaceConnection } from '@praxis/protocol';
import { createRelayConnectionProof } from './device_identity.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyContext = encoder.encode('praxis-relay-http-v1\0');

interface RelayHttpEnvelope {
  access: WorkspaceConnection['access'];
  method: string;
  path: string;
  contentType: string | null;
  body: string | null;
}

interface RelayHttpResponseHead {
  status: number;
  contentType: string | null;
}

type RelayHttpStreamFrame =
  | { frame: 'start'; data: { payload: string } }
  | { frame: 'chunk'; data: { sequence: number; payload: string } }
  | { frame: 'end' }
  | { frame: 'error'; data: { reason: string } };

export type RelayConnectionRequestPort = (
  endpoint: string,
  connectionTicket: string,
  body: Uint8Array,
  signal?: AbortSignal,
) => Promise<Response>;

export const browserRelayConnectionRequest = async (
  endpoint: string,
  connectionTicket: string,
  body: Uint8Array,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Response> => {
  const proof = await createRelayConnectionProof(connectionTicket, 'POST', endpoint);
  return fetcher(endpoint, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: {
      authorization: `Bearer ${connectionTicket}`,
      dpop: proof,
      'content-type': 'application/octet-stream',
    },
    body: ownedBuffer(body),
    ...(signal ? { signal } : {}),
  });
};

export class RelayAuthorizationError extends Error {
  constructor() {
    super('Relay 连接认证失败（401）');
  }
}

// A completed exchange proves this tunnel is attached, even when another adapter read it.
const readyRoutes = new WeakMap<WorkspaceConnection, RelayConnectionRequestPort>();

export function isRelayRouteReady(route: WorkspaceConnection, port: RelayConnectionRequestPort) {
  return readyRoutes.get(route) === port;
}

export async function relayHttpRequest(
  route: WorkspaceConnection,
  path: string,
  init: RequestInit,
  relayRequest: RelayConnectionRequestPort = browserRelayConnectionRequest,
  renew?: (expired: WorkspaceConnection) => Promise<WorkspaceConnection>,
  readDeadline = Date.now() + 12_000,
): Promise<Response> {
  if (!route.relay) throw new Error('Workspace has no Relay route');
  if (
    route.relay.scope.runtimeId !== route.runtimeId ||
    route.relay.scope.nodeId !== route.nodeId ||
    route.relay.expiresAt <= Date.now()
  ) {
    throw new Error('Workspace Relay route is invalid or expired');
  }
  const relay = route.relay;
  if (!('frameKey' in relay) || typeof relay.frameKey !== 'string' || !relay.frameKey) {
    throw new Error('工作区连接缺少 Relay 加密密钥');
  }
  const access = route.access;
  if (!access || !('workspaceId' in access) || access.workspaceId !== route.workspaceId ||
      !('profile' in access) || access.profile !== 'workspace_client_v1' ||
      !access.token || !Number.isFinite(access.expiresAt) || access.expiresAt <= Date.now()) {
    throw new Error('工作区授权无效或已过期');
  }
  const frameKey = await relayKey(relay.frameKey);
  const headers = new Headers(init.headers);
  const envelope: RelayHttpEnvelope = {
    access,
    method: init.method ?? 'GET',
    path,
    contentType: headers.get('content-type'),
    body: init.body == null ? null : encodeBase64(await bodyBytes(init.body)),
  };
  const sealed = await seal(
    frameKey,
    'client-http',
    0,
    encoder.encode(JSON.stringify(envelope)),
  );
  const retryRead = async () => {
    if (!renew || envelope.method !== 'GET') throw new RelayAuthorizationError();
    init.signal?.throwIfAborted();
    const fresh = await renew(route);
    init.signal?.throwIfAborted();
    if (fresh.workspaceId !== route.workspaceId || fresh.runtimeId !== route.runtimeId ||
        fresh.relay?.scope.tenantId !== relay.scope.tenantId || fresh.relay?.scope.userId !== relay.scope.userId) {
      throw new Error('工作区连接不匹配');
    }
    if (Date.now() >= readDeadline) throw new Error('工作区重连超时，请稍后重试');
    return relayHttpRequest(fresh, path, init, relayRequest, undefined, readDeadline);
  };
  // The node attaches the tunnel on its next 10-second heartbeat. Never replay a mutation.
  const deadline = Math.min(relay.expiresAt, readDeadline);
  let response: Response;
  // Renewing the ticket must not restart the initial burst. Leave a probe
  // after the next Node heartbeat within the shared 12-second read budget.
  let delay = renew ? 150 : 1200;
  try {
    for (;;) {
      response = await relayRequest(relay.endpoint, relay.connectionTicket, sealed, init.signal ?? undefined);
      if (!response.ok) readyRoutes.delete(route);
      if (response.status === 401) {
        await response.body?.cancel();
        throw new RelayAuthorizationError();
      }
      if (response.status !== 503 || envelope.method !== 'GET') break;
      // A tunnel can disappear before its ticket expires. Rotate once within the original read budget.
      if (renew && (delay >= 1000 || Date.now() + delay >= deadline)) {
        await response.body?.cancel();
        return retryRead();
      }
      if (Date.now() + delay >= deadline) break;
      await response.body?.cancel();
      await new Promise<void>((resolve, reject) => {
        const signal = init.signal;
        signal?.throwIfAborted();
        const abort = () => {
          clearTimeout(timer);
          reject(signal?.reason);
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', abort);
          resolve();
        }, delay);
        signal?.addEventListener('abort', abort, { once: true });
      });
      init.signal?.throwIfAborted();
      delay = Math.min(delay * 2, 3200);
    }
  } catch (error) {
    readyRoutes.delete(route);
    if (!(error instanceof RelayAuthorizationError)) throw error;
    return retryRead();
  }
  if (!response.ok) {
    throw Object.assign(new Error(`Relay request failed (${response.status})`), { status: response.status });
  }
  if (!response.body) throw new Error('Relay returned an empty HTTP stream');
  const frames = relayFrameReader(response.body);
  const first = await frames.next();
  if (!first || first.frame !== 'start') {
    await frames.cancel();
    throw new Error('Relay HTTP stream did not start with response metadata');
  }
  const plaintext = await open(
    frameKey,
    'node-http-start',
    0,
    decodeBase64(first.data.payload),
  );
  const responseHead = JSON.parse(decoder.decode(plaintext)) as RelayHttpResponseHead;
  if (!Number.isInteger(responseHead.status) || responseHead.status < 100 || responseHead.status > 599) {
    await frames.cancel();
    throw new Error('Relay Runtime response status is invalid');
  }
  if (responseHead.status === 401 && renew && envelope.method === 'GET') {
    await frames.cancel();
    return retryRead();
  }
  const responseHeaders = new Headers();
  if (responseHead.contentType) {
    responseHeaders.set('content-type', responseHead.contentType);
  }
  let expectedSequence = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const frame = await frames.next();
        if (!frame) throw new Error('Relay HTTP stream closed before the end frame');
        if (frame.frame === 'end') {
          if (responseHead.status >= 200 && responseHead.status < 300) readyRoutes.set(route, relayRequest);
          controller.close();
          return;
        }
        if (frame.frame === 'error') throw new Error(frame.data.reason);
        if (frame.frame !== 'chunk' || frame.data.sequence !== expectedSequence) {
          throw new Error('Relay HTTP stream sequence is invalid');
        }
        const chunk = await open(
          frameKey,
          'node-http-chunk',
          expectedSequence,
          decodeBase64(frame.data.payload),
        );
        expectedSequence += 1;
        controller.enqueue(chunk);
      } catch (error) {
        readyRoutes.delete(route);
        controller.error(error);
        await frames.cancel(error);
      }
    },
    async cancel(reason) {
      await frames.cancel(reason);
    },
  });
  return new Response(body, {
    status: responseHead.status,
    headers: responseHeaders,
  });
}

function relayFrameReader(stream: ReadableStream<Uint8Array>): {
  next(): Promise<RelayHttpStreamFrame | null>;
  cancel(reason?: unknown): Promise<void>;
} {
  const reader = stream.getReader();
  const utf8 = new TextDecoder();
  let buffer = '';
  let completed = false;
  return {
    async next() {
      for (;;) {
        const boundary = buffer.indexOf('\n');
        if (boundary >= 0) {
          const line = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 1);
          if (!line) continue;
          return JSON.parse(line) as RelayHttpStreamFrame;
        }
        if (completed) {
          if (!buffer) return null;
          const line = buffer;
          buffer = '';
          return JSON.parse(line) as RelayHttpStreamFrame;
        }
        const { done, value } = await reader.read();
        completed = done;
        buffer += utf8.decode(value, { stream: !done });
      }
    },
    async cancel(reason) {
      completed = true;
      await reader.cancel(reason);
    },
  };
}

async function seal(
  key: CryptoKey,
  direction: string,
  sequence: number,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sequenceBytes = new Uint8Array(8);
  new DataView(sequenceBytes.buffer).setBigUint64(0, BigInt(sequence));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: nonce,
        additionalData: encoder.encode(`praxis-relay-http-v1:${direction}:${sequence}`),
      },
      key,
      ownedBuffer(plaintext),
    ),
  );
  return concatenate(sequenceBytes, nonce, ciphertext);
}

async function open(
  key: CryptoKey,
  direction: string,
  sequence: number,
  sealed: Uint8Array,
): Promise<Uint8Array> {
  if (sealed.byteLength < 36) throw new Error('Relay payload is truncated');
  const observed = Number(new DataView(sealed.buffer, sealed.byteOffset, 8).getBigUint64(0));
  if (observed !== sequence) throw new Error('Relay payload sequence is invalid');
  return new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: sealed.slice(8, 20),
        additionalData: encoder.encode(`praxis-relay-http-v1:${direction}:${sequence}`),
      },
      key,
      sealed.slice(20),
    ),
  );
}

async function relayKey(token: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest(
    'SHA-256',
    ownedBuffer(concatenate(keyContext, encoder.encode(token))),
  );
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function bodyBytes(body: BodyInit): Promise<Uint8Array> {
  if (typeof body === 'string') return encoder.encode(body);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

function concatenate(...values: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(values.reduce((size, value) => size + value.byteLength, 0));
  let offset = 0;
  for (const value of values) {
    output.set(value, offset);
    offset += value.byteLength;
  }
  return output;
}

function ownedBuffer(value: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(value.byteLength);
  new Uint8Array(buffer).set(value);
  return buffer;
}

export function encodeBase64(value: Uint8Array): string {
  const bytes = value as Uint8Array & { toBase64?(): string };
  if (bytes.toBase64) return bytes.toBase64();
  let binary = '';
  for (let offset = 0; offset < value.length; offset += 0x8000) {
    binary += String.fromCharCode(...value.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export function decodeBase64(value: string): Uint8Array {
  const bytes = Uint8Array as typeof Uint8Array & { fromBase64?(encoded: string): Uint8Array };
  if (bytes.fromBase64) return bytes.fromBase64(value);
  const binary = atob(value);
  const output = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) output[i] = binary.charCodeAt(i);
  return output;
}
