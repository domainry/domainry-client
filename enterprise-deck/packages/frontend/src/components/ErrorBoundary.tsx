import { Trans } from '@lingui/react/macro';
import * as Sentry from '@sentry/react';
import { Button } from '@verdent/design';
import { RefreshCw } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertIcon } from '../generated/icons';
import { logger } from '../utils/logger';
import { telemetry } from '../utils/telemetry';
import { clearWorkspaceState } from '../utils/WorkspaceStateStorage';
import { clearAppPersistentState } from '../models/AppController';

interface FallbackRenderProps {
  error: Error;
  errorInfo?: ErrorInfo;
  retry: () => void;
}

interface Props {
  children: ReactNode;
  scope: string;
  fallback?: ReactNode;
  /** Render prop for custom fallback with retry capability */
  fallbackRender?: (props: FallbackRenderProps) => ReactNode;
  /** Enable auto-retry on error, will retry up to maxRetryCount times before showing fallback */
  autoRetry?: boolean;
  /** Max retry count when autoRetry is enabled, default 3 */
  maxRetryCount?: number;
  /** Delay in ms between retries, default 100ms */
  retryDelayMs?: number;
}

interface State {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
  retryCount: number;
}

/**
 * 使用 SHA-256 生成错误签名的哈希值，用于去重
 * 采用 Web Crypto API 提供强哈希算法，避免碰撞
 */
async function hashErrorSignature(error: Error, componentStack?: string | null): Promise<string> {
  // 组合完整的错误信息
  const fullSignature = `${error.name}|${error.message}|${error.stack || ''}|${componentStack || ''}`;

  // 使用 SHA-256 算法
  const encoder = new TextEncoder();
  const data = encoder.encode(fullSignature);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));

  // 转换为十六进制字符串
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Report error to Sentry with rich context
 * @param error - The caught error
 * @param errorInfo - React ErrorInfo with component stack
 * @param scope - ErrorBoundary scope identifier
 * @param errorHash - Pre-computed error hash for deduplication
 */
function reportToSentry(
  error: Error,
  errorInfo: ErrorInfo,
  scope: string,
  errorHash: string,
): void {
  try {
    Sentry.withScope(sentryScope => {
      // Set tags for filtering and aggregation
      sentryScope.setTags({
        scope,
        error_source: 'react',
        error_boundary: 'true',
      });

      // Set structured context
      sentryScope.setContext('react', {
        componentStack: errorInfo.componentStack ?? 'N/A',
        scope,
      });

      // Set extra debugging information
      sentryScope.setExtras({
        errorName: error.name,
        errorHash, // Full hash for accurate deduplication reference
        timestamp: new Date().toISOString(),
      });

      // Set custom fingerprint for better grouping in Sentry
      // Use full hash to ensure accurate error grouping and avoid collisions
      // Matches the deduplication strategy in reportedErrors cache
      sentryScope.setFingerprint(['error-boundary', errorHash]);

      // Capture the exception
      Sentry.captureException(error);
    });
  } catch (sentryError) {
    // Sentry reporting should never break the app
    console.warn('[ErrorBoundary] Failed to report error to Sentry:', sentryError);
  }
}

class ErrorBoundary extends Component<Props, State> {
  // 用于去重的错误签名缓存，避免重复上报相同错误
  // 限制最大数量为 100，防止内存泄漏
  // Map<errorSignature, timestamp> 记录错误签名及其上报时间，便于基于时间清理
  private static reportedErrors = new Map<string, number>();
  private static readonly MAX_REPORTED_ERRORS = 100;
  private static readonly ERROR_TTL = 60 * 60 * 1000; // 1小时后过期
  private static readonly CLEANUP_INTERVAL = 10 * 60 * 1000; // 每10分钟清理一次
  private static lastCleanupTime = Date.now();

  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, retryCount: 0 };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const { autoRetry, maxRetryCount = 3, retryDelayMs = 100 } = this.props;
    const { retryCount } = this.state;

    console.error(
      `[ErrorBoundary:${this.props.scope}] caught an error (retry ${retryCount}/${maxRetryCount}):`,
      error,
      errorInfo,
    );
    this.setState({ errorInfo });

    try {
      // 本地日志立即同步落盘
      logger.error(`React component error: ${error.message}`, {
        name: error.name,
        message: error.message,
        stack: error.stack,
        scope: this.props.scope,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString(),
      });

      // 异步计算哈希并上报（避免阻塞渲染）
      void hashErrorSignature(error, errorInfo.componentStack)
        .then(errorSignature => {
          // 远端上报（仅首次上报，避免重复）
          if (!ErrorBoundary.reportedErrors.has(errorSignature)) {
            const now = Date.now();

            // 基于时间的定期清理：每隔 CLEANUP_INTERVAL 清理一次过期条目
            if (now - ErrorBoundary.lastCleanupTime >= ErrorBoundary.CLEANUP_INTERVAL) {
              const expiryThreshold = now - ErrorBoundary.ERROR_TTL;
              // 删除超过 ERROR_TTL 的过期条目
              for (const [sig, timestamp] of ErrorBoundary.reportedErrors.entries()) {
                if (timestamp < expiryThreshold) {
                  ErrorBoundary.reportedErrors.delete(sig);
                }
              }
              ErrorBoundary.lastCleanupTime = now;
            }

            // 如果缓存仍超过上限，清空一半最旧的条目（基于时间戳）
            if (ErrorBoundary.reportedErrors.size >= ErrorBoundary.MAX_REPORTED_ERRORS) {
              const entries = Array.from(ErrorBoundary.reportedErrors.entries());
              // 按时间戳升序排序（旧的在前）
              entries.sort((a, b) => a[1] - b[1]);
              // 保留后半部分（新的错误）
              const toKeep = entries.slice(Math.floor(entries.length / 2));
              ErrorBoundary.reportedErrors = new Map(toKeep);
            }

            ErrorBoundary.reportedErrors.set(errorSignature, now);

            // Report to Sentry with rich context
            reportToSentry(error, errorInfo, this.props.scope, errorSignature);

            // Report to internal telemetry
            telemetry.error(`error_boundary_${this.props.scope}`, error, {
              componentStack: errorInfo.componentStack ?? '',
            });
          }
        })
        .catch(hashError => {
          // 哈希计算失败，静默处理但记录警告
          console.warn('[ErrorBoundary] Failed to hash error signature:', hashError);
        });
    } catch (loggingError) {
      // 上报失败不应影响错误 UI 的展示
      console.warn('[ErrorBoundary] Failed to log/report error:', loggingError);
    }

    // Auto-retry logic: schedule retry if enabled and within retry limit
    if (autoRetry && retryCount < maxRetryCount) {
      // 清理可能已存在的计时器，防止连续错误时创建多余计时器
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
      }
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.setState(state => ({
          hasError: false,
          retryCount: state.retryCount + 1,
        }));
      }, retryDelayMs);
    }
  }

  componentDidUpdate(_prevProps: Props, prevState: State) {
    // 成功恢复后重置 retryCount：从有错误状态变为无错误状态，说明子组件已正常渲染
    if (prevState.hasError && !this.state.hasError && this.state.retryCount > 0) {
      this.setState({ retryCount: 0 });
    }
  }

  componentWillUnmount() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private retry = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined, retryCount: 0 });
  };

  render() {
    const { autoRetry, maxRetryCount = 3, fallbackRender } = this.props;
    const { hasError, retryCount, error, errorInfo } = this.state;

    // If autoRetry is enabled and still within retry limit, don't render fallback yet
    if (hasError && autoRetry && retryCount < maxRetryCount) {
      // Return null during retry transition to avoid flashing
      return null;
    }

    if (hasError) {
      // Prefer fallbackRender (render prop with retry capability)
      if (fallbackRender && error) {
        return fallbackRender({ error, errorInfo, retry: this.retry });
      }
      // Fallback to static fallback element
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      return (
        <div className='flex flex-col items-center justify-center min-h-screen p-8 bg-clear-50'>
          <div className='max-w-lg w-full bg-clear-100 backdrop-blur-sm rounded-xl border border-clear-200 p-8 animate-fadeIn'>
            <div className='flex items-center gap-3 mb-6'>
              <div className='flex items-center justify-center w-12 h-12 rounded-full bg-clear-900'>
                <AlertIcon size={24} className='text-danger' />
              </div>
              <h1 className='text-2xl font-semibold text-clear-900'>
                <Trans>Something went wrong</Trans>
              </h1>
            </div>

            <p className='text-clear-700 mb-6 leading-relaxed'>
              <Trans>
                An unexpected error occurred. Please try refreshing the page. If the problem
                persists, contact support.
              </Trans>
            </p>

            <details className='mb-6 group'>
              <summary className='cursor-pointer text-sm font-medium text-clear-600 hover:text-clear-800 flex items-center gap-2 select-none'>
                <span className='group-open:rotate-90 transition-transform inline-block'>▶</span>
                <Trans>Error details</Trans>
              </summary>
              <div className='mt-3 p-4 bg-clear-900 rounded-lg text-xs font-mono text-danger overflow-auto max-h-64 border border-clear-300'>
                <div className='text-danger-700 dark:text-danger-300 whitespace-pre-wrap break-all'>
                  {this.state.error && this.state.error.toString()}
                  {this.state.errorInfo && this.state.errorInfo.componentStack}
                </div>
              </div>
            </details>

            <Button
              startContent={<RefreshCw size={18} />}
              onPress={() => {
                clearWorkspaceState();
                clearAppPersistentState();
                window.location.reload();
              }}
              className='w-full text-clear-reverse-800 bg-clear-900'
            >
              <Trans>Reload Page</Trans>
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
