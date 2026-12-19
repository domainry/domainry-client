import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { logger } from '@/utils/logger';

type IntegrationDisplayTarget = 'all' | 'installed' | 'recommended';
type IntegrationClickTarget = 'connect' | 'install' | 'try_in_chat' | 'delete' | 'view';
type IntegrationDetailClickTarget = 'install' | 'try_in_chat' | 'uninstall';
type IntegrationLoadingStatus = 'start' | 'end' | 'error' | 'mark';
type IntegrationLoadingExt = Record<
  string,
  string | number | boolean | null | undefined
>;

const truncateValue = (value: string, maxLength: number): string =>
  value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;

function getErrorExt(error: unknown): IntegrationLoadingExt {
  if (error instanceof Error) {
    return {
      error_name: error.name,
      error_message: truncateValue(error.message, 200),
    };
  }
  return {
    error_message: truncateValue(String(error), 200),
  };
}

export const logIntegrationLoadingStage = (
  stage: string,
  status: IntegrationLoadingStatus,
  ext: IntegrationLoadingExt = {},
) => {
  const fields = {
    metric_version: 1,
    stage,
    status,
    ...ext,
  };
  logger.info('integration loading stage', fields);
  try {
    telemetryService.log(LogEntry.integrationAction, {
      page: 'integration',
      from: 'settings',
      type: 'performance',
      target: 'loading_stage',
      ext: fields,
    });
  } catch (error) {
    console.warn('Integration loading telemetry error:', error);
  }
};

export async function measureIntegrationLoadingStage<T>(
  stage: string,
  operation: () => Promise<T>,
  ext: IntegrationLoadingExt = {},
): Promise<T> {
  const startMs = performance.now();
  logIntegrationLoadingStage(stage, 'start', ext);
  try {
    const result = await operation();
    logIntegrationLoadingStage(stage, 'end', {
      ...ext,
      duration_ms: Math.round(performance.now() - startMs),
    });
    return result;
  } catch (error) {
    logIntegrationLoadingStage(stage, 'error', {
      ...ext,
      duration_ms: Math.round(performance.now() - startMs),
      ...getErrorExt(error),
    });
    throw error;
  }
}

/** 列表页展现 */
export const logIntegrationDisplay = (target: IntegrationDisplayTarget) => {
  try {
    telemetryService.log(LogEntry.integrationAction, {
      page: 'integration',
      from: 'settings',
      type: 'display',
      target,
      ext: {},
    });
  } catch (error) {
    console.warn('Integration display telemetry error:', error);
  }
};

/** 列表页点击 */
export const logIntegrationClick = (target: IntegrationClickTarget, toolName: string) => {
  try {
    telemetryService.log(LogEntry.integrationAction, {
      page: 'integration',
      from: 'settings',
      type: 'click',
      target,
      ext: { tool_name: toolName },
    });
  } catch (error) {
    console.warn('Integration click telemetry error:', error);
  }
};

/** 详情页展现 */
export const logIntegrationDetailDisplay = (toolName: string) => {
  try {
    telemetryService.log(LogEntry.integrationAction, {
      page: 'integration_detail',
      from: 'settings',
      type: 'display',
      ext: { tool_name: toolName },
    });
  } catch (error) {
    console.warn('Integration detail display telemetry error:', error);
  }
};

/** 详情页点击 */
export const logIntegrationDetailClick = (
  target: IntegrationDetailClickTarget,
  toolName: string,
) => {
  try {
    telemetryService.log(LogEntry.integrationAction, {
      page: 'integration_detail',
      from: 'settings',
      type: 'click',
      target,
      ext: { tool_name: toolName },
    });
  } catch (error) {
    console.warn('Integration detail click telemetry error:', error);
  }
};
