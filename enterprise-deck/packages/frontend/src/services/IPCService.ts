import {
  IPCEventType,
  VerdentAPI,
  VerdentErrorCode,
  VerdentEvent,
  VerdentIPCResponse,
  VerdentIPCStreamResponse,
  VerdentStreamHandles,
} from '@verdent/main/types';
import debug from 'debug';
import type { IpcRendererEvent } from 'electron';
import { isObservable, toJS } from 'mobx';

import { resolveTransportProxyProperty } from './transportProxy';

// 局部类型声明，只在此模块中有效
interface VerdentWindow {
  verdentIPC: {
    invoke: <T>(channel: string, ...args: ValidIpcArg<Serializable>[]) => Promise<T>;
    postMessage: (channel: string, message: ValidIpcArg<Serializable>, transfer?: any[]) => void;
    send: (channel: string, ...args: any[]) => void;
  };
  verdentEvent: VerdentEvent;
}

const apiLog = debug('verdent:ipc-call');
const eventLog = debug('verdent:ipc-event');
const streamLog = debug('verdent:ipc-stream');

/**
 * 可序列化的值类型定义，用于 IPC 通信
 * 只允许能够通过 Electron IPC 序列化的类型
 */
type Serializable =
  | string
  | number
  | boolean
  | null
  | undefined
  | Date
  | ArrayBuffer
  | ArrayBufferView
  | Serializable[]
  | { [key: string]: Serializable };

/**
 * 排除不可序列化类型的条件类型
 * 如果传入函数、Symbol、Promise、WeakMap、WeakSet 会编译出错
 */
type ValidIpcArg<T> = T extends (...args: any[]) => any
  ? never
  : T extends symbol
    ? never
    : T extends Promise<any>
      ? never
      : T extends WeakMap<any, any>
        ? never
        : T extends WeakSet<any>
          ? never
          : T extends Serializable
            ? T
            : never;

export class IPCError extends Error {
  constructor(
    public errorCode: VerdentErrorCode,
    message?: string,
  ) {
    super(message || errorCode);
    this.name = 'IPCError';
    this.errorCode = errorCode;
  }
}

/**
 * 检查错误是否是序列化/克隆相关错误
 */
function isSerializationError(error: any): boolean {
  if (!error) {
    return false;
  }

  // 1. 首先检查错误名称（最可靠）
  if (error.name === 'DataCloneError') {
    return true;
  }

  // 2. 检查错误码（如果存在）
  if (error.code === 'ERR_INVALID_ARG_TYPE' || error.code === 'ERR_INVALID_ARG_VALUE') {
    return true;
  }

  // 3. 最后使用字符串匹配作为兜底（适配不同版本的错误消息）
  if (typeof error.message !== 'string') {
    return false;
  }

  const message = error.message.toLowerCase();

  // 常见的序列化错误特征
  const serializationPatterns = [
    'could not be cloned',
    'datacloneerror',
    'structuredclone',
    'circular reference',
    'converting circular structure',
    'cannot serialize',
    'do not support',
    'not serializable',
    'proxy object',
    '$mobx',
  ];

  return serializationPatterns.some(pattern => message.includes(pattern));
}

/**
 * 上报序列化问题
 */
function reportSerializationIssue(channel: string, args: any[], error: Error) {
  const report = {
    timestamp: new Date().toISOString(),
    channel,
    errorMessage: error.message,
    errorStack: error.stack,
    argsInfo: args.map((arg, index) => {
      try {
        return {
          index,
          type: typeof arg,
          isArray: Array.isArray(arg),
          isObservable: isObservable(arg),
          constructor: arg?.constructor?.name,
          // 尝试检测 Proxy
          isProxy: arg !== null && typeof arg === 'object' && isObservable(arg),
        };
      } catch (e) {
        return {
          index,
          type: typeof arg,
          error: 'Failed to inspect argument',
          errorMessage: (e as Error).message,
        };
      }
    }),
  };

  // 输出到控制台
  console.error(
    '🔴 [IPC Serialization Error]',
    `\nChannel: ${channel}`,
    `\nError: ${error.message}`,
    '\nArgs Info:',
    report.argsInfo,
    '\nFull Report:',
    report,
  );

  apiLog('❌ [error] error data %s %o', channel, report);
  return report;
}

/**
 * 深度转换 MobX observable 对象为纯 JavaScript 对象
 *
 * 处理以下场景：
 * 1. 顶层 observable 对象
 * 2. 嵌套 observable 对象（外层普通对象，内层 observable）
 * 3. 数组中包含 observable
 * 4. 循环引用检测
 *
 * @param value - 需要转换的值
 * @param seen - 用于检测循环引用并缓存结果的 WeakMap
 * @returns 纯 JavaScript 对象
 */
const IN_PROGRESS = Symbol('deepToJS:in-progress');

export function deepToJS(value: any, seen = new WeakMap<object, any>()): Serializable {
  // 处理原始类型和 null
  if (value === null || typeof value !== 'object') {
    return value;
  }

  // 循环引用检测
  if (seen.has(value)) {
    const cached = seen.get(value);
    if (cached === IN_PROGRESS) {
      console.warn('[deepToJS] Circular reference detected, breaking cycle');
      return undefined;
    }
    return cached;
  }

  // 标记已访问（防止循环引用）
  seen.set(value, IN_PROGRESS);

  // 处理 MobX observable
  // 在标记之后处理，防止 observable 自身形成的循环引用
  if (isObservable(value)) {
    const plain = toJS(value);
    const converted = deepToJS(plain, seen);
    seen.set(value, converted);
    return converted;
  }

  // 处理 Date 对象
  if (value instanceof Date) {
    const cloned = new Date(value.getTime());
    seen.set(value, cloned);
    return cloned;
  }

  // 处理 ArrayBuffer
  if (value instanceof ArrayBuffer) {
    const cloned = value.slice(0); // 克隆 ArrayBuffer
    seen.set(value, cloned);
    return cloned;
  }

  // 处理 TypedArray 和 DataView
  if (ArrayBuffer.isView(value)) {
    // TypedArray 有 slice 方法，DataView 需要特殊处理
    if ('slice' in value && typeof value.slice === 'function') {
      const clonedView = value.slice(); // 克隆 TypedArray
      seen.set(value, clonedView);
      return clonedView;
    }
    // DataView 需要创建新的 ArrayBuffer
    const buffer = value.buffer.slice(0);
    const dataView = new DataView(buffer, value.byteOffset, value.byteLength);
    seen.set(value, dataView);
    return dataView;
  }

  // 处理数组
  if (Array.isArray(value)) {
    const result: any[] = [];
    for (let i = 0; i < value.length; i += 1) {
      // biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn requires ES2022, but frontend targets ES2020.
      if (Object.prototype.hasOwnProperty.call(value, i)) {
        result[i] = deepToJS(value[i], seen);
      }
    }
    seen.set(value, result);
    return result;
  }

  // 处理普通对象
  const result: Record<string, any> = {};
  for (const key in value) {
    // biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn requires ES2022, but frontend targets ES2020.
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      result[key] = deepToJS(value[key], seen);
    }
  }
  seen.set(value, result);

  return result;
}
async function invoke<T>(channel: string, ...args: ValidIpcArg<Serializable>[]): Promise<T> {
  if (channel === 'verdent:sessions:getCheckpointFileContent') {
    const [sessionId, checkpointId, filePath] = args;
    console.info('[checkpoint-file-content] transport=electron-ipc phase=invoke', {
      sessionId,
      checkpointId,
      filePath,
    });
  }
  const response: VerdentIPCResponse<T> = await (
    window as unknown as VerdentWindow
  ).verdentIPC.invoke(channel, ...args);
  if (response.success) {
    return response.data;
  }
  throw new IPCError(response.errorCode || 'unknown', response.errorMessage);
}

export interface StreamWithCancel<T> extends AsyncGenerator<T, void, unknown> {
  cancel: () => void;
  [Symbol.asyncDispose](): Promise<void>;
}

function invokeStream<T>(channel: string, ...args: any[]): StreamWithCancel<T> {
  const channelId = `${channel}-${Date.now()}-${Math.random()}`;
  const replyChannel = `${channelId}:stream`;
  const cancelChannel = `${channelId}:cancel`;

  streamLog('🚀 [stream] %s %o', channel, args);

  const verdentWindow = window as unknown as VerdentWindow;

  const messageQueue: VerdentIPCStreamResponse<T>[] = [];
  let streamEnded = false;
  let cancelSent = false;
  let streamError: Error | null = null;
  let waitingResolve: ((value: IteratorResult<T>) => void) | null = null;

  const cleanup = () => {
    verdentWindow.verdentEvent.removeAllListeners(replyChannel as keyof IPCEventType);
  };

  const endStream = () => {
    if (streamEnded) {
      return;
    }
    streamEnded = true;
    cleanup();
    if (waitingResolve) {
      waitingResolve({ done: true, value: undefined });
      waitingResolve = null;
    }
  };

  const requestCancel = () => {
    if (streamEnded || cancelSent) {
      return;
    }
    cancelSent = true;
    streamLog('🚫 [stream cancel] %s', channel);
    verdentWindow.verdentIPC.send(cancelChannel);
    endStream();
  };

  const handleMessage = (_event: IpcRendererEvent, ...eventArgs: unknown[]) => {
    const response = eventArgs[0] as VerdentIPCStreamResponse<T>;
    // too-many
    // streamLog('📨 [stream message] %s %o', channelId, channel, response);

    if (response.type === 'done') {
      endStream();
      return;
    }

    if (response.type === 'error') {
      streamError = new IPCError(response.errorCode, response.errorMessage);
      endStream();
      return;
    }

    if (response.type === 'data') {
      if (waitingResolve) {
        waitingResolve({ done: false, value: response.data });
        waitingResolve = null;
      } else {
        messageQueue.push(response);
      }
    }
  };

  verdentWindow.verdentEvent.on(replyChannel as keyof IPCEventType, handleMessage);

  verdentWindow.verdentIPC.send(channel, channelId, ...args);

  async function* generator(): AsyncGenerator<T, void, unknown> {
    try {
      while (true) {
        if (streamError) {
          throw streamError;
        }

        if (messageQueue.length > 0) {
          const response = messageQueue.shift()!;
          if (response.type === 'data') {
            yield response.data;
            continue;
          }
        }

        if (streamEnded) {
          break;
        }

        const result = await new Promise<IteratorResult<T>>(res => {
          waitingResolve = res;
        });

        if (streamError) {
          throw streamError;
        }

        if (result.done) {
          break;
        }

        yield result.value;
      }
    } finally {
      streamLog('🛑 [stream end] %s', channel);
      if (streamEnded) {
        cleanup();
      } else {
        requestCancel();
      }
    }
  }

  const gen = generator();

  const streamWithCancel: StreamWithCancel<T> = {
    [Symbol.asyncIterator]() {
      return this;
    },
    next: (...args: [] | [unknown]) => gen.next(...args),
    return: value => {
      requestCancel();
      return gen.return(value);
    },
    throw: error => {
      requestCancel();
      return gen.throw(error);
    },
    async [Symbol.asyncDispose]() {
      requestCancel();
      await gen.return(undefined);
    },
    cancel: requestCancel,
  };

  return streamWithCancel;
}

// 类型工具：移除 IPCResponse 包装
type UnwrapIPCResponse<T> =
  T extends Promise<VerdentIPCResponse<infer U>>
    ? Promise<U>
    : T extends (...args: any[]) => Promise<VerdentIPCResponse<infer U>>
      ? (...args: Parameters<T>) => Promise<U>
      : T extends Record<string, any>
        ? { [K in keyof T]: UnwrapIPCResponse<T[K]> }
        : T;

export type UnwrappedVerdentAPI = UnwrapIPCResponse<VerdentAPI>;

// 提取被 wrapStreamHandler 包装的 Yield 类型
type UnwrapStreamHandler<T> = T extends {
  (event: any, channelId: any, handlerName: any, ...args: infer Args): any;
  __yieldType?: infer Yield;
}
  ? (...args: Args) => StreamWithCancel<Yield>
  : T;

// 递归解包整个 streamHandles 结构
type UnwrapStreamHandlers<T> =
  T extends Record<string, any>
    ? {
        [K in keyof T]: T[K] extends (...args: any[]) => any
          ? UnwrapStreamHandler<T[K]>
          : UnwrapStreamHandlers<T[K]>;
      }
    : T;

// 创建递归代理函数
function createNestedProxy(basePath: string[] = []): any {
  return new Proxy(() => {}, {
    get: (target, prop: string | symbol, receiver) =>
      resolveTransportProxyProperty(target, prop, receiver, segment =>
        createNestedProxy([...basePath, segment]),
      ),

    apply: async (target, thisArg, args: ValidIpcArg<Serializable>[]) => {
      // 当代理对象被当作函数调用时，生成 IPC 通道名并调用 invoke
      const channel = `verdent:${basePath.join(':')}`;
      const containsSecrets = channel === 'verdent:deploy:updateEnvironmentForPublish' ||
        channel.startsWith('verdent:enterpriseKnowledge:') ||
        channel.startsWith('verdent:enterprise:');

      try {
        // 第一次尝试：直接使用原始参数
        apiLog('🚀 [invoke] %s %o', channel, containsSecrets ? '[redacted]' : args);
        const result = await invoke(channel, ...args);
        apiLog('✅ [result] %s %o', channel, containsSecrets ? '[redacted]' : result);
        return result;
      } catch (error) {
        // Report serialization-shaped failures, but never retry an IPC call.
        // `ipcRenderer.invoke()` provides no acknowledgement boundary that can
        // prove the main-process handler did not already run. Retrying a
        // side-effecting call such as sessions.send can therefore submit the
        // same user message twice. Callers must pass serializable data on the
        // first attempt; application errors are surfaced unchanged.
        if (isSerializationError(error)) {
          reportSerializationIssue(channel, containsSecrets ? [] : args, error as Error);
        }

        apiLog('❌ [error] %s %o', channel, error);
        throw error;
      }
    },
  });
}
// 从 VerdentStreamHandles 推导出客户端流式 API 类型
type StreamAPI = UnwrapStreamHandlers<VerdentStreamHandles>;

export const ipcService: UnwrappedVerdentAPI = createNestedProxy();

/**
 * Default project dir is process-stable for the duration of a session (only
 * changes when the user edits Settings; that flow already does its own
 * roundtrip). Cache it so the homepage NewTaskView optimistic-jump path can
 * skip an IPC round-trip on every send.
 */
let _defaultProjectDirCache: Promise<string> | null = null;
export function getCachedDefaultProjectDir(): Promise<string> {
  if (!_defaultProjectDirCache) {
    _defaultProjectDirCache = ipcService.projects.getDefaultProjectDir().catch(err => {
      // Don't poison the cache on failure — let the next caller retry.
      _defaultProjectDirCache = null;
      throw err;
    });
  }
  return _defaultProjectDirCache;
}

// 流式调用代理
function createStreamProxy<T = any>(basePath: string[] = []): T {
  return new Proxy(() => {}, {
    get: (target, prop: string | symbol, receiver) =>
      resolveTransportProxyProperty(target, prop, receiver, segment =>
        createStreamProxy([...basePath, segment]),
      ),

    apply: (target, thisArg, args: any[]) => {
      const channel = `verdent:${basePath.join(':')}`;
      return invokeStream(channel, ...args);
    },
  }) as T;
}

export const streamService = createStreamProxy<StreamAPI>();

class IPCEvent implements VerdentEvent {
  /**
   * postMessage to ipc, use ipcMain.on to listen to the message
   */
  postMessage(channel: string, message: ValidIpcArg<Serializable>, transfer?: any[]): void {
    window.postMessage(
      { __bridge: 'verdent:ipc-bridge', channel, payload: message },
      '*',
      transfer ?? [],
    );
  }

  on<K extends keyof IPCEventType>(
    eventName: K,
    callback: (event: IpcRendererEvent, ...args: Parameters<IPCEventType[K]>) => void,
  ) {
    const wrapped = (event: IpcRendererEvent, ...args: Parameters<IPCEventType[K]>) => {
      eventLog('received event %s %o', eventName, args);
      callback(event, ...args);
    };

    const disposer = (window as unknown as VerdentWindow).verdentEvent.on(eventName, wrapped);
    return disposer;
  }

  removeAllListeners(eventName: keyof IPCEventType) {
    (window as unknown as VerdentWindow).verdentEvent.removeAllListeners(eventName);
  }

  eventNames() {
    return (window as unknown as VerdentWindow).verdentEvent.eventNames() as (keyof IPCEventType)[];
  }
}

export const ipcEvent = new IPCEvent();
