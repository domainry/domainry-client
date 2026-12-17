import { decodeBase64, encodeBase64, validProjectPath } from '@domainry/client-core';
import type { ConversationContentBlock } from '@praxis/protocol';
import type { IZCodeAgentService } from '@zcode/services';
import type { AttachmentRef } from '@zcode/shared/zcode-protocol-v4';
import { parseMentionMarkdown } from '@/mentions/mentionMarkdown.js';
import { confirmProjectFiles } from './projectFileConfirmation.js';
import { type GooseAcpRuntime, workspaceIdFromPath, workspacePathForId } from './praxisAcpRuntime.js';

type Methods = Pick<IZCodeAgentService,
  'attachmentBeginV4' | 'attachmentChunkV4' | 'attachmentCommitV4' | 'attachmentAbortV4' |
  'attachmentReadV4' | 'attachmentPreviewSourceV4'>;
type Target = { workspacePath: string; sessionId: string };
type FileEntry = {
  scope: string; name: string; mime: string; bytes: Uint8Array<ArrayBuffer>; touched: number;
};
type Upload = FileEntry & {
  checksum: string;
  chunks: number; next: number; offset: number;
};
const MiB = 1024 * 1024;
const textLimit = MiB / 4;
const unsupported = '仅支持 UTF-8 文本（最多 256 KiB）和 PNG、JPEG、WebP 图片（最多 1 MiB）';
const missing = '附件已失效或不属于当前会话，请重新选择';
const decoder = new TextDecoder('utf-8', { fatal: true });

function validName(name: string) {
  return name && name !== '.' && name !== '..' && name.length <= 255 && !/[\/\\\x00-\x1f\x7f]/.test(name);
}

function imageType(bytes: Uint8Array) {
  const starts = (...prefix: number[]) => prefix.every((byte, i) => byte === bytes[i]);
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (starts(255, 216, 255)) return 'image/jpeg';
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

function checkTextBytes(bytes: Uint8Array) {
  if (bytes.length > textLimit || bytes.includes(0)) throw new Error(unsupported);
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function textOf(bytes: Uint8Array) {
  checkTextBytes(bytes);
  try { return decoder.decode(bytes); } catch { throw new Error(unsupported); }
}

// V4 opens its inline UTF-8 reader for text material. Only project verified
// in-memory resource blocks this way, never untrusted paths or binary refs.
export function previewRef(item: AttachmentRef, block: ConversationContentBlock | undefined): AttachmentRef {
  return block?.type === 'resource' && block.resource.mimeType === 'text/plain'
    ? { ...item, sourceKind: 'clipboard-text' }
    : item;
}

export function workspaceAttachments(runtime: GooseAcpRuntime, confirmFiles = confirmProjectFiles) {
  const uploads = new Map<string, Upload>();
  const files = new Map<string, FileEntry>();
  runtime.lifetime?.addEventListener('abort', () => {
    uploads.clear();
    files.clear();
  }, { once: true });

  function scope(target: Target) {
    if (runtime.lifetime?.aborted) throw new Error(missing);
    const key = runtime.attachmentScope?.(target.sessionId, target.workspacePath);
    if (!key) throw new Error(missing);
    return key;
  }

  function get<T extends FileEntry>(store: Map<string, T>, key: string, target: Target) {
    const item = store.get(key);
    if (!item || item.scope !== scope(target)) throw new Error(missing);
    item.touched = Date.now();
    return item;
  }

  function reserve(totalBytes: number, count = 1) {
    let size = totalBytes;
    for (const store of [uploads, files]) {
      for (const [key, item] of store) {
        if (Date.now() - item.touched > 30 * 60000) store.delete(key);
        else size += item.bytes.length;
      }
    }
    if (size > 16 * MiB || uploads.size + files.size + count > 256) throw new Error('附件缓存已满，请重新打开客户端');
  }

  // Only decode subsequent Goose resource blocks. Never open a path or fetch a URI from history.
  function restore(target: Target, block: string): AttachmentRef | null {
    const match = /^--- Resource: attachment:\/\/local\/([^\r\n/]+) ---\n([\s\S]*)\n---\n$/.exec(block);
    if (!match?.[1] || !match[2] || match[2].length > textLimit) return null;
    try {
      const fileName = decodeURIComponent(match[1]);
      if (!validName(fileName)) return null;
      const owner = scope(target);
      const bytes = new TextEncoder().encode(match[2]);
      checkTextBytes(bytes);
      const mime = 'text/plain';
      for (const [ref, file] of files) {
        if (file.scope === owner && file.name === fileName && file.mime === mime &&
            sameBytes(file.bytes, bytes)) {
          file.touched = Date.now();
          return { ref, fileName, mime, bytes: bytes.length, sourceKind: 'clipboard-text' };
        }
      }
      reserve(bytes.length);
      const ref = 'praxis-attachment:' + crypto.randomUUID();
      files.set(ref, { scope: owner, name: fileName, mime, bytes, touched: Date.now() });
      return { ref, fileName, mime, bytes: bytes.length, sourceKind: 'clipboard-text' };
    } catch {
      return null;
    }
  }

  let active: Target | undefined;
  function focus(target: Target) {
    active = target;
  }

  async function paste({ text, filename = 'paste.txt' }: { text: string; filename?: string }) {
    if (!active) throw new Error(missing);
    const owner = scope(active);
    if (!validName(filename) || !text || text.length > textLimit) throw new Error(unsupported);
    const bytes = new TextEncoder().encode(text);
    checkTextBytes(bytes);
    reserve(bytes.length);
    const localPath = 'praxis-attachment:' + crypto.randomUUID();
    files.set(localPath, { scope: owner, name: filename, mime: 'text/plain', bytes, touched: Date.now() });
    return { filename, localPath, mimeType: 'text/plain' as const, sizeBytes: bytes.length };
  }

  async function projectFiles(target: Target, text: string, remaining: number): Promise<AttachmentRef[]> {
    const id = workspaceIdFromPath(target.workspacePath);
    if (!id) throw new Error('工作区路径无效');
    const base = workspacePathForId(id) + '/';
    const paths = new Set<string>();
    for (const part of parseMentionMarkdown(text)) {
      if (part.type !== 'file' || !part.href?.startsWith('/praxis/workspaces/')) continue;
      const path = part.href;
      const relative = path.slice(base.length);
      if (!path.startsWith(base) || !validProjectPath(relative) || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path)) {
        throw new Error('只能引用当前工作区内的有效文件');
      }
      if (!path.startsWith(target.workspacePath + '/')) paths.add(relative);
    }
    if (!paths.size) return [];
    if (paths.size > remaining) throw new Error('每条消息最多添加 16 个附件');
    const owner = scope(target);
    const check = () => {
      const roots = runtime.sessionProject(target.sessionId, target.workspacePath)?.roots ?? [];
      if (scope(target) !== owner || [...paths].some(path => !roots.some(root => (base + path).startsWith(root + '/')))) {
        throw new Error('引用文件不在当前项目内，请重新选择');
      }
    };
    check();
    if (!await confirmFiles([...paths], runtime.lifetime)) throw new Error('已取消发送');
    check();
    const transport = await runtime.getTransport(id);
    if (!transport) throw new Error('工作区尚未就绪');
    const staged = new Map<string, FileEntry>();
    let size = 0;
    const refs: AttachmentRef[] = [];
    for (const path of paths) {
      check();
      const file = await transport.readFile(id, path);
      check();
      if (file.path !== path || file.truncated || file.encoding !== 'utf8' || !file.content) {
        throw new Error('请选择完整、非空的 UTF-8 文本文件');
      }
      const bytes = new TextEncoder().encode(file.content);
      checkTextBytes(bytes);
      const fileName = path.split('/').at(-1)!;
      if (!validName(fileName)) throw new Error('文件名称无效');
      size += bytes.length;
      if (size > MiB) throw new Error('正文和文本附件合计不能超过 1 MiB');
      const ref = 'praxis-attachment:' + crypto.randomUUID();
      const mime = 'text/plain';
      staged.set(ref, { scope: owner, name: fileName, mime, bytes, touched: Date.now() });
      refs.push({ ref, fileName, mime, bytes: bytes.length, sourceKind: 'clipboard-text' });
    }
    reserve(size, staged.size);
    for (const [ref, entry] of staged) files.set(ref, entry);
    return refs;
  }

  const methods: Methods = {
    async attachmentBeginV4(input) {
      const { uploadId, fileName, mime, totalBytes, totalChunks, checksum } = input;
      const owner = scope(input);
      if (!validName(fileName) ||
          !Number.isSafeInteger(totalBytes) || totalBytes < 1 || totalBytes > MiB ||
          !Number.isSafeInteger(totalChunks) || totalChunks < 1 || totalChunks > 16 ||
          uploads.has(uploadId)) throw new Error(unsupported);
      reserve(totalBytes);
      uploads.set(uploadId, {
        scope: owner, name: fileName, mime, checksum, chunks: totalChunks, next: 0,
        offset: 0, bytes: new Uint8Array(totalBytes), touched: Date.now(),
      });
      return { uploadId, state: 'staging', nextChunkIndex: 0 };
    },
    async attachmentChunkV4(input) {
      const file = get(uploads, input.uploadId, input);
      if (file.next !== input.chunkIndex || file.next >= file.chunks || input.dataBase64.length > 524288) {
        throw new Error('附件分块无效');
      }
      const chunk = decodeBase64(input.dataBase64);
      if (!chunk.length || chunk.length > file.bytes.length - file.offset) throw new Error('附件长度不符');
      file.bytes.set(chunk, file.offset);
      file.offset += chunk.length;
      return { uploadId: input.uploadId, nextChunkIndex: ++file.next };
    },
    async attachmentCommitV4(input) {
      const file = get(uploads, input.uploadId, input);
      if (file.offset !== file.bytes.length || file.next !== file.chunks) throw new Error('附件传输不完整');
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', file.bytes));
      const hash = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
      if (file.checksum !== 'sha256:' + hash) throw new Error('附件校验失败');
      if (get(uploads, input.uploadId, input) !== file) throw new Error(missing);
      const image = imageType(file.bytes);
      if (image || file.mime.startsWith('image/')) {
        if (image !== file.mime) throw new Error(unsupported);
      } else {
        if (file.mime === 'application/pdf' || file.mime.startsWith('video/')) throw new Error(unsupported);
        textOf(file.bytes);
      }
      const ref = 'praxis-attachment:' + crypto.randomUUID();
      uploads.delete(input.uploadId);
      files.set(ref, file);
      return { ref };
    },
    async attachmentAbortV4(input) {
      if (uploads.has(input.uploadId)) {
        get(uploads, input.uploadId, input);
        uploads.delete(input.uploadId);
      }
    },
    async attachmentPreviewSourceV4(input) {
      get(files, input.ref, input);
      return { kind: 'chunked' };
    },
    async attachmentReadV4(input) {
      const { bytes } = get(files, input.ref, input);
      const { offset, limit } = input;
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > bytes.length ||
          !Number.isSafeInteger(limit) || limit <= 0) throw new Error('附件读取范围无效');
      const end = Math.min(offset + limit, bytes.length);
      return { dataBase64: encodeBase64(bytes.subarray(offset, end)), totalBytes: bytes.length,
        mediaType: imageType(bytes) ?? 'text/plain', nextOffset: end < bytes.length ? end : null };
    },
  };

  function resolve(target: Target, refs: AttachmentRef[], text: string): ConversationContentBlock[] {
    if (refs.length > 16) throw new Error('每条消息最多添加 16 个附件');
    let binaryBytes = 0;
    let textBytes = new TextEncoder().encode(text).length;
    return refs.map((item): ConversationContentBlock => {
      const file = get(files, item.ref, target);
      if (file.name !== item.fileName || file.mime !== item.mime || file.bytes.length !== item.bytes) throw new Error(missing);
      const image = imageType(file.bytes);
      if (image) {
        binaryBytes += file.bytes.length;
        if (binaryBytes > MiB) throw new Error('图片合计不能超过 1 MiB');
        return { type: 'image', mimeType: image, data: encodeBase64(file.bytes) };
      }
      textBytes += file.bytes.length;
      if (textBytes > MiB) throw new Error('正文和文本附件合计不能超过 1 MiB');
      return { type: 'resource', resource: {
        uri: 'attachment://local/' + encodeURIComponent(file.name), mimeType: 'text/plain', text: textOf(file.bytes),
      } };
    });
  }
  return { methods, resolve, restore, focus, paste, projectFiles };
}
