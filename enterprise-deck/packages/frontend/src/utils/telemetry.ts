import { telemetryService } from '../services/TelemetryService';

type TelemetryExt = Record<string, string | number | boolean | null>;
type TelemetryExtInput = Record<string, string | number | boolean | undefined | null>;

function serializeExt(ext?: TelemetryExtInput): TelemetryExt {
  if (!ext) return {};
  const result: TelemetryExt = {};
  for (const [key, value] of Object.entries(ext)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

function bizLog(level: string, target: string, ext?: TelemetryExt): void {
  try {
    telemetryService.bizLog(level, target, ext);
  } catch (e) {
    console.warn('Telemetry bizLog failed:', e);
  }
}

function info(target: string, ext?: TelemetryExtInput | string): void {
  try {
    const normalizedExt = typeof ext === 'string' ? { message: ext } : serializeExt(ext);
    bizLog('info', target, normalizedExt);
  } catch (e) {
    console.warn('Telemetry info failed:', e);
  }
}

function warn(target: string, ext?: TelemetryExtInput | string): void {
  try {
    const normalizedExt = typeof ext === 'string' ? { message: ext } : serializeExt(ext);
    bizLog('warn', target, normalizedExt);
  } catch (e) {
    console.warn('Telemetry warn failed:', e);
  }
}

function error(
  target: string,
  error?: Error | string | TelemetryExtInput,
  ext?: TelemetryExtInput,
): void {
  try {
    const isError = error instanceof Error;
    const isString = typeof error === 'string';
    const errorMessage = isError ? error.message : isString ? error : undefined;
    const errorStack = isError ? error.stack : undefined;

    let normalizedExt: TelemetryExt;
    if (errorMessage !== undefined) {
      normalizedExt = serializeExt(ext);
    } else if (error && typeof error === 'object' && !isError) {
      normalizedExt = {
        ...serializeExt(error as TelemetryExtInput),
        ...serializeExt(ext),
      };
    } else {
      normalizedExt = serializeExt(ext);
    }

    bizLog('error', target, {
      ...normalizedExt,
      ...(errorMessage !== undefined ? { error_message: errorMessage } : {}),
      ...(errorStack !== undefined ? { error_stack: errorStack } : {}),
    });
  } catch (e) {
    console.warn('Telemetry error failed:', e);
  }
}

export const telemetry = {
  info,
  warn,
  error,
};
