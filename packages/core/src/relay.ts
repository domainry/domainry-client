import type { WorkspaceConnection } from '@praxis/protocol';
import { createRelayConnectionProof } from './device_identity.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyContext = encoder.encode('praxis-relay-http-v1\0');

interface RelayHttpEnvelope {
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

export const browserRelayConnectionRequest: RelayConnectionRequestPort = async (
  endpoint,
  connectionTicket,
  body,
  signal,
) => {
  const proof = await createRelayConnectionProof(connectionTicket, 'POST', endpoint);
  return fetch(endpoint, {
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

export async function relayHttpRequest(
  route: WorkspaceConnection,
  path: string,
  init: RequestInit,
  relayRequest: RelayConnectionRequestPort = browserRelayConnectionRequest,
): Promise<Response> {
  if (!route.relay) throw new Error('Workspace has no Relay route');
  if (
    route.relay.scope.runtimeId !== route.runtimeId ||
    route.relay.scope.nodeId !== route.nodeId ||
    route.relay.expiresAt <= Date.now()
  ) {
    throw new Error('Workspace Relay route is invalid or expired');
  }
  const headers = new Headers(init.headers);
  const envelope: RelayHttpEnvelope = {
    method: init.method ?? 'GET',
    path,
    contentType: headers.get('content-type'),
    body: init.body == null ? null : encodeBase64(await bodyBytes(init.body)),
  };
  const sealed = await seal(
    route.access.token,
    'client-http',
    0,
    encoder.encode(JSON.stringify(envelope)),
  );
  const response = await relayRequest(
    route.relay.endpoint,
    route.relay.connectionTicket,
    sealed,
    init.signal ?? undefined,
  );
  if (!response.ok) {
    throw new Error(`Relay request failed (${response.status})`);
  }
  if (!response.body) throw new Error('Relay returned an empty HTTP stream');
  const frames = relayFrameReader(response.body);
  const first = await frames.next();
  if (!first || first.frame !== 'start') {
    await frames.cancel();
    throw new Error('Relay HTTP stream did not start with response metadata');
  }
  const plaintext = await open(
    route.access.token,
    'node-http-start',
    0,
    decodeBase64(first.data.payload),
  );
  const responseHead = JSON.parse(decoder.decode(plaintext)) as RelayHttpResponseHead;
  if (!Number.isInteger(responseHead.status) || responseHead.status < 100 || responseHead.status > 599) {
    await frames.cancel();
    throw new Error('Relay Runtime response status is invalid');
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
          controller.close();
          return;
        }
        if (frame.frame === 'error') throw new Error(frame.data.reason);
        if (frame.frame !== 'chunk' || frame.data.sequence !== expectedSequence) {
          throw new Error('Relay HTTP stream sequence is invalid');
        }
        const chunk = await open(
          route.access.token,
          'node-http-chunk',
          expectedSequence,
          decodeBase64(frame.data.payload),
        );
        expectedSequence += 1;
        controller.enqueue(chunk);
      } catch (error) {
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
  token: string,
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
      await relayKey(token),
      ownedBuffer(plaintext),
    ),
  );
  return concatenate(sequenceBytes, nonce, ciphertext);
}

async function open(
  token: string,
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
      await relayKey(token),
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

function encodeBase64(value: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < value.length; offset += 0x8000) {
    binary += String.fromCharCode(...value.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
