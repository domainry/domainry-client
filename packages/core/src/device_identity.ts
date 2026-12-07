import type {
  ResolveApprovalCommand,
  TrustedApprovalRequest,
  WorkspaceId,
} from '@domainry/code-protocol';
import type { DeviceRegistrationInput, ConsoleDevice } from './transports.js';

const DATABASE_NAME = 'domainry-device-identity';
const STORE_NAME = 'keys';
const KEY_ID = 'primary';

interface StoredDeviceKey {
  id: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

let deviceKeyPromise: Promise<StoredDeviceKey> | null = null;

export async function createDeviceRegistration(
  displayName: string,
  platform: ConsoleDevice['platform'],
  installationId: string,
): Promise<DeviceRegistrationInput> {
  const key = await deviceKey();
  const publicKey = base64Url(new Uint8Array(await crypto.subtle.exportKey('raw', key.publicKey)));
  const issuedAt = Date.now();
  const keyFingerprint = `sha256:${hex(new Uint8Array(await crypto.subtle.digest('SHA-256', base64UrlBytes(publicKey))))}`;
  const unsigned = { displayName, platform, installationId, keyFingerprint, publicKey };
  return {
    display_name: displayName,
    platform,
    installation_id: installationId,
    key_fingerprint: keyFingerprint,
    public_key: publicKey,
    proof: {
      issued_at: issuedAt,
      signature: await sign(key.privateKey, unsigned, 'domainry-console-device-registration-v1', issuedAt),
    },
  };
}

export async function createTrustedApprovalRequest(
  workspaceId: WorkspaceId,
  command: ResolveApprovalCommand,
): Promise<TrustedApprovalRequest> {
  const key = await deviceKey();
  const issuedAt = Date.now();
  const unsigned = {
    workspaceId,
    command: {
      approvalId: command.approvalId,
      expectedVersion: command.expectedVersion,
      deviceId: command.deviceId,
      decision: command.decision,
      respondedAt: command.respondedAt,
    },
  };
  return {
    workspaceId,
    command,
    authentication: {
      issuedAt,
      signature: await sign(
        key.privateKey,
        unsigned,
        'domainry-trusted-approval-v1',
        issuedAt,
      ),
    },
  };
}

async function deviceKey(): Promise<StoredDeviceKey> {
  deviceKeyPromise ??= loadOrCreateDeviceKey();
  return deviceKeyPromise;
}

async function loadOrCreateDeviceKey(): Promise<StoredDeviceKey> {
  const database = await openDatabase();
  const existing = await request<StoredDeviceKey | undefined>(
    database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(KEY_ID),
  );
  if (existing) return existing;
  const generated = (await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    await crypto.subtle.exportKey('pkcs8', generated.privateKey),
    'Ed25519',
    false,
    ['sign'],
  );
  const stored: StoredDeviceKey = {
    id: KEY_ID,
    privateKey,
    publicKey: generated.publicKey,
  };
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).add(stored);
  await transactionComplete(transaction);
  return stored;
}

async function sign(
  privateKey: CryptoKey,
  value: unknown,
  context: string,
  issuedAt: number,
): Promise<string> {
  const payload = new TextEncoder().encode(`${JSON.stringify(value)}\n${context}\n${issuedAt}`);
  return base64Url(new Uint8Array(await crypto.subtle.sign('Ed25519', privateKey, payload)));
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error('Unable to open device key storage'));
  });
}

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error ?? new Error('Device key operation failed'));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Device key write failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Device key write aborted'));
  });
}
