import { ipcService } from '../services/IPCService';

type ConsoleErrorArgs = unknown[];

// 在任何导入之前保存原始 console.error 引用
// 这样可以确保 logger 模块中的 console.error 调用不会被拦截
const originalConsoleError = console.error;

/**
 * 格式化参数为字符串，处理各种数据类型
 */
function formatArg(arg: unknown): string {
  if (arg === null) return 'null';
  if (arg === undefined) return 'undefined';

  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }

  if (typeof arg === 'object') {
    try {
      return JSON.stringify(arg, null, 2);
    } catch {
      return String(arg);
    }
  }

  return String(arg);
}

/**
 * 从参数列表中提取 Error 对象的堆栈信息
 */
function extractErrorStack(args: ConsoleErrorArgs): string | undefined {
  const error = args.find((arg): arg is Error => arg instanceof Error);
  return error?.stack;
}

/**
 * 初始化 console.error 拦截器
 * 所有 console.error 调用会自动落盘到本地日志
 */
export function initConsoleInterceptor(): void {
  // Web 模式下 rendererLog 走 tRPC HTTP 请求，fetch 失败会触发浏览器内部
  // console.error（不可拦截），再被本拦截器捕获形成无限循环。
  // Web 模式下直接跳过。

  let isLogging = false;

  console.error = (...args: ConsoleErrorArgs) => {
    // 调用原始 console.error，保持控制台输出不变
    originalConsoleError.apply(console, args);

    // 如果正在记录日志，直接返回，避免递归
    if (isLogging) return;

    try {
      isLogging = true; // 设置标志，表示正在记录日志

      // 格式化所有参数为消息字符串
      const message = args.map(arg => formatArg(arg)).join(' ');

      // 提取错误堆栈（如果存在）
      const stack = extractErrorStack(args);

      // 直接使用 ipcService 落盘到本地日志，避免通过 logger 重入 console.error
      void ipcService.rendererLog
        .write({
          level: 'error',
          message,
          meta: {
            source: 'console.error',
            stack,
            timestamp: new Date().toISOString(),
          },
        })
        .catch(error => {
          // 日志写入失败，静默处理
          originalConsoleError('[consoleInterceptor] Failed to write log:', error);
        });
    } catch (error) {
      // 拦截器失败不应影响应用运行，静默处理
      originalConsoleError('[consoleInterceptor] Failed to log error:', error);
    } finally {
      isLogging = false; // 清除标志
    }
  };
}
