/**
 * Safe execution utilities
 *
 * Provides synchronous and asynchronous safe execution functions with error handling,
 * delayed reporting, and custom error handling capabilities.
 *
 * Use Cases:
 * - Wrapping risky operations that might throw errors (e.g., parsing JSON, accessing localStorage)
 * - Executing third-party library calls that may fail unexpectedly
 * - Handling user-triggered actions where errors should not crash the application
 * - Performing background tasks where errors need to be logged but not interrupt the flow
 * - Implementing graceful degradation patterns in UI components
 *
 * Advantages:
 * - Non-blocking: Errors are handled asynchronously, preventing UI freezes
 * - Automatic error reporting: Errors are automatically logged and reported to telemetry
 * - Configurable error handling: Support for custom error callbacks and context information
 * - Delayed reporting: Uses requestIdleCallback to avoid impacting main thread performance
 * - Type-safe: Full TypeScript support with proper type inference
 * - Robust: Multiple layers of error handling ensure failures don't cascade
 *
 */

import { logger } from './logger';
import { telemetry } from './telemetry';

/**
 * 安全执行配置选项
 */
export interface SafeExecuteOptions<F = unknown> {
  /**
   * 是否在错误时抛出异常（默认 false，吞掉错误）
   */
  throwOnError?: boolean;

  /**
   * 是否延迟上报错误（默认 true，使用 requestIdleCallback）
   */
  delayReport?: boolean;

  /**
   * 自定义错误处理回调
   * 在错误捕获后、上报前调用
   */
  onError?: (error: unknown) => void;

  /**
   * 上下文信息，用于错误上报和日志记录
   */
  context?: Record<string, unknown>;

  /**
   * 错误上报的 target（默认 'safeExecute'）
   */
  target?: string;

  /**
   * 错误时的兜底返回值
   * 当 throwOnError 为 false 时，如果发生错误，将返回此值
   * 可以是直接的值，也可以是一个返回该值的函数
   * 类型不受执行函数返回类型限制，可以是任意类型
   * 如果未提供，则返回 undefined
   */
  fallback?: F | (() => F);
}

/**
 * Default configuration
 */
const DEFAULT_OPTIONS: Required<Omit<SafeExecuteOptions, 'fallback'>> = {
  throwOnError: false,
  delayReport: true,
  onError: () => {},
  context: {},
  target: 'safeExecute',
};

/**
 * Schedule delayed execution, prefer requestIdleCallback, fallback to setTimeout
 */
function scheduleDelayed(callback: () => void): void {
  if (typeof requestIdleCallback !== 'undefined') {
    // Execute when browser is idle
    requestIdleCallback(callback, { timeout: 5000 });
  } else {
    // Fallback to setTimeout with minimal delay
    setTimeout(callback, 0);
  }
}

/**
 * Type guard to check if fallback is a function
 */
function isFallbackFunction<F>(fallback: F | (() => F)): fallback is () => F {
  return typeof fallback === 'function';
}

/**
 * Handle error: log, report, and invoke callback
 */
function handleError(
  error: unknown,
  options: Required<Omit<SafeExecuteOptions, 'fallback'>>,
  functionName?: string,
): void {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorStack = error instanceof Error ? error.stack : undefined;

  // Local logging (synchronous, immediate)
  try {
    logger.error(`[${options.target}] ${functionName || 'execution'} failed`, {
      error: errorMessage,
      stack: errorStack,
      ...options.context,
    });
  } catch (logError) {
    // Logging failure should not affect main flow
    console.warn('[safeExecute] Failed to log error:', logError);
  }

  // Custom error handler callback
  try {
    options.onError(error);
  } catch (callbackError) {
    // Callback error should not affect main flow
    console.warn('[safeExecute] Error callback failed:', callbackError);
  }

  // Error reporting (can be delayed)
  const reportError = () => {
    try {
      // telemetry.error accepts Error | string | TelemetryExtInput, need to convert unknown
      const errorForReport =
        error instanceof Error ? error : typeof error === 'string' ? error : undefined;
      telemetry.error(options.target, errorForReport, {
        function_name: functionName,
        ...options.context,
      });
    } catch (reportError) {
      // Reporting failure should not affect main flow
      console.warn('[safeExecute] Failed to report error:', reportError);
    }
  };

  if (options.delayReport) {
    scheduleDelayed(reportError);
  } else {
    reportError();
  }
}

/**
 * 安全执行同步函数
 *
 * @param fn 要执行的函数
 * @param options 配置选项
 * @returns 函数执行结果，如果出错且 throwOnError 为 false，返回 fallback 值或 undefined
 *
 * @example
 * ```typescript
 * // 基本用法：吞掉错误，延迟上报
 * const result = safeExecute(() => {
 *   return riskyOperation();
 * });
 *
 * // 抛出错误，立即上报
 * const result = safeExecute(
 *   () => riskyOperation(),
 *   { throwOnError: true, delayReport: false }
 * );
 *
 * // 带上下文信息
 * const result = safeExecute(
 *   () => processData(data),
 *   {
 *     context: { dataId: data.id, operation: 'process' },
 *     target: 'dataProcessing'
 *   }
 * );
 *
 * // 自定义兜底返回值（直接值，类型与执行函数返回类型不同）
 * const result = safeExecute(
 *   () => parseNumber(input), // 返回 number | null
 *   { fallback: '' } // 出错时返回空字符串，类型为 string
 * );
 *
 * // 自定义兜底返回值（函数）
 * const result = safeExecute(
 *   () => parseNumber(input),
 *   { fallback: () => getDefaultNumber() } // 出错时调用函数获取默认值
 * );
 * ```
 */
export function safeExecute<T, F = unknown>(
  fn: () => T,
  options?: SafeExecuteOptions<F>,
): T | F | undefined {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const functionName = fn.name || 'anonymous';

  try {
    return fn();
  } catch (error) {
    handleError(error, opts, functionName);

    if (opts.throwOnError) {
      throw error;
    }

    if (opts.fallback === undefined) {
      return undefined;
    }

    // If fallback is a function, call it; otherwise return the value directly
    // Wrap fallback function call in try-catch to handle potential errors
    try {
      return isFallbackFunction(opts.fallback) ? opts.fallback() : opts.fallback;
    } catch (fallbackError) {
      // If fallback itself throws an error, log it and return undefined
      // This prevents fallback errors from propagating and causing cascading failures
      handleError(fallbackError, opts, `${functionName}.fallback`);
      return undefined;
    }
  }
}

/**
 * 安全执行异步函数
 *
 * @param fn 要执行的异步函数
 * @param options 配置选项
 * @returns Promise，resolve 函数执行结果，如果出错且 throwOnError 为 false，resolve fallback 值或 undefined
 *
 * @example
 * ```typescript
 * // 基本用法：吞掉错误，延迟上报
 * const result = await safeExecuteAsync(async () => {
 *   return await fetchData();
 * });
 *
 * // 抛出错误，立即上报
 * const result = await safeExecuteAsync(
 *   async () => await fetchData(),
 *   { throwOnError: true, delayReport: false }
 * );
 *
 * // 带上下文和自定义错误处理
 * const result = await safeExecuteAsync(
 *   async () => await processFile(filePath),
 *   {
 *     context: { filePath, userId: user.id },
 *     target: 'fileProcessing',
 *     onError: (error) => {
 *       // 自定义错误处理，比如显示用户提示
 *       showToast('处理文件失败');
 *     }
 *   }
 * );
 *
 * // 自定义兜底返回值（直接值，类型与执行函数返回类型不同）
 * const result = await safeExecuteAsync(
 *   async () => await fetchUserData(userId), // 返回 User | null
 *   { fallback: { id: '', name: 'Unknown' } } // 出错时返回默认用户对象，类型为 { id: string, name: string }
 * );
 *
 * // 自定义兜底返回值（函数）
 * const result = await safeExecuteAsync(
 *   async () => await fetchUserData(userId),
 *   { fallback: () => createDefaultUser(userId) } // 出错时调用函数创建默认用户
 * );
 * ```
 */
export async function safeExecuteAsync<T, F = unknown>(
  fn: () => Promise<T>,
  options?: SafeExecuteOptions<F>,
): Promise<T | F | undefined> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const functionName = fn.name || 'anonymous';

  try {
    return await fn();
  } catch (error) {
    handleError(error, opts, functionName);

    if (opts.throwOnError) {
      throw error;
    }

    if (opts.fallback === undefined) {
      return undefined;
    }

    // If fallback is a function, call it; otherwise return the value directly
    // Wrap fallback function call in try-catch to handle potential errors
    try {
      return isFallbackFunction(opts.fallback) ? opts.fallback() : opts.fallback;
    } catch (fallbackError) {
      // If fallback itself throws an error, log it and return undefined
      // This prevents fallback errors from propagating and causing cascading failures
      handleError(fallbackError, opts, `${functionName}.fallback`);
      return undefined;
    }
  }
}
