import {
  browserRelayConnectionRequest,
  decodeBase64,
  encodeBase64,
  RelayAuthorizationError,
  relayProofKeyThumbprint as browserRelayProofKeyThumbprint,
  type RelayConnectionRequestPort,
  type RelayProofKeyThumbprintPort,
} from '@domainry/client-core';

type NativeRelayEvent =
  | { type: 'head'; status: number; content_type: string }
  | { type: 'chunk'; data: string }
  | { type: 'end' }
  | { type: 'error'; reason: string };

export const relayProofKeyThumbprintPort: RelayProofKeyThumbprintPort = isDesktopShell()
  ? nativeRelayProofKeyThumbprint
  : browserRelayProofKeyThumbprint;

export const relayConnectionRequestPort: RelayConnectionRequestPort = isDesktopShell()
  ? nativeRelayConnectionRequest
  : (endpoint, ticket, body, signal) =>
      browserRelayConnectionRequest(endpoint, ticket, body, signal, async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.startsWith('/v1/routes/') && (import.meta.env.DEV || url.origin !== window.location.origin)) {
          return fetch('/api/engineer/relay' + url.pathname, init);
        }
        return fetch(input, init);
      });

async function nativeRelayProofKeyThumbprint(): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('desktop_relay_proof_key_thumbprint');
}

async function nativeRelayConnectionRequest(
  endpoint: string,
  connectionTicket: string,
  body: Uint8Array,
  signal?: AbortSignal,
): Promise<Response> {
  if (signal?.aborted) throw new DOMException('Relay request aborted', 'AbortError');
  const { Channel, invoke } = await import('@tauri-apps/api/core');
  const requestId = crypto.randomUUID();
  let streamController: ReadableStreamDefaultController<Uint8Array>;
  let headReceived = false;
  let completed = false;
  let resolveHead!: (value: { status: number; contentType: string }) => void;
  let rejectHead!: (reason: unknown) => void;
  const head = new Promise<{ status: number; contentType: string }>((resolve, reject) => {
    resolveHead = resolve;
    rejectHead = reject;
  });
  const cancelNative = (): void => {
    void invoke('desktop_relay_cancel', { requestId });
  };
  const cleanup = (): void => signal?.removeEventListener('abort', abort);
  const fail = (error: unknown): void => {
    if (completed) return;
    completed = true;
    cleanup();
    if (headReceived) streamController.error(error);
    else rejectHead(error);
  };
  const abort = (): void => {
    cancelNative();
    fail(new DOMException('Relay request aborted', 'AbortError'));
  };
  signal?.addEventListener('abort', abort, { once: true });
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
    },
    cancel() {
      if (!completed) cancelNative();
      completed = true;
      cleanup();
    },
  });
  const events = new Channel<NativeRelayEvent>();
  events.onmessage = event => {
    if (completed) return;
    if (event.type === 'error') {
      fail(event.reason === 'Relay 请求失败（401）' ? new RelayAuthorizationError() : new Error(event.reason));
      return;
    }
    if (event.type === 'head') {
      if (headReceived || (event.status !== 503 && (event.status !== 200 || event.content_type !== 'application/x-ndjson'))) {
        fail(new Error('Relay returned invalid response metadata'));
        return;
      }
      headReceived = true;
      resolveHead({ status: event.status, contentType: event.content_type });
      return;
    }
    if (!headReceived) {
      fail(new Error('Relay response stream started without metadata'));
      return;
    }
    if (event.type === 'chunk') {
      try {
        streamController.enqueue(decodeBase64(event.data));
      } catch {
        cancelNative();
        fail(new Error('桌面 Relay 返回了无法解码的数据'));
      }
      return;
    }
    if (event.type === 'end') {
      completed = true;
      cleanup();
      streamController.close();
      return;
    }
  };
  try {
    await invoke('desktop_relay_request', {
      requestId,
      endpoint,
      connectionTicket,
      body: encodeBase64(body),
      onEvent: events,
    });
  } catch {
    fail(new Error('Unable to start the secure desktop Relay request'));
  }
  const responseHead = await head;
  return new Response(stream, {
    status: responseHead.status,
    headers: { 'content-type': responseHead.contentType },
  });
}

function isDesktopShell(): boolean {
  return '__TAURI_INTERNALS__' in window;
}
