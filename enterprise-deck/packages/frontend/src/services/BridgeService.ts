import type { RendererContract, VerdentBridge, VerdentEnv } from '@verdent/main/types';
import debug from 'debug';
import { resolveTransportProxyProperty } from './transportProxy';

// 部分handler类型定义
type PartialRendererHandlers = Partial<{
  [K in keyof RendererContract]: RendererContract[K] extends { args: infer A; result: infer R }
    ? (args: A) => R | Promise<R>
    : never;
}>;

declare global {
  interface Window {
    verdentBridge: VerdentBridge;
    verdentEnv: VerdentEnv;
    rendererRPC: {
      registerHandlers: (handlers: PartialRendererHandlers) => void;
    };
  }
}

const bridgeLog = debug('verdent:bridge-call');

// 创建递归代理函数
function createBridgeProxy(basePath: string[] = []): any {
  return new Proxy(() => {}, {
    get: (target, prop: string | symbol, receiver) =>
      resolveTransportProxyProperty(target, prop, receiver, segment =>
        createBridgeProxy([...basePath, segment]),
      ),

    apply: (target, thisArg, args: any[]) => {
      // 当代理对象被当作函数调用时，调用 window.verdentBridge 上的对应方法
      const methodPath = basePath.join('.');
      try {
        bridgeLog('🚀 [call] %s %o', methodPath, args);

        // 获取 window.verdentBridge 上的方法
        let method: any = window.verdentBridge;
        for (const prop of basePath) {
          method = method[prop];
        }

        if (typeof method !== 'function') {
          throw new Error(`Method ${methodPath} is not a function`);
        }

        const result = method.apply(window.verdentBridge, args);
        bridgeLog('✅ [result] %s %o', methodPath, result);
        return result;
      } catch (error) {
        bridgeLog('❌ [error] %s %o', methodPath, error);
        throw error;
      }
    },
  });
}

export const bridgeService: VerdentBridge = createBridgeProxy();
