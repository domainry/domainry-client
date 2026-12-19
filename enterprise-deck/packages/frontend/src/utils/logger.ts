import { RendererLogLevel } from '@verdent/main/types';

import { ipcService } from '../services/IPCService';

type LogMeta = Record<string, unknown> | undefined;

/**
 * 在开发模式下同步打印到浏览器控制台，方便即时观察日志
 */
const emitConsoleLogInDev = (level: RendererLogLevel, message: string, meta?: LogMeta) => {
  if (!import.meta.env.DEV) {
    return;
  }

  const loggers: Record<RendererLogLevel, typeof console.log> = {
    debug: console.debug,
    info: console.info,
    warn: console.warn,
    error: console.error,
  };

  const logger = loggers[level] || console.log;
  const prefix = `[renderer:${level}] ${message}`;

  logger(prefix, ...(meta !== undefined ? [meta] : []));
};

const sendLog = (level: RendererLogLevel, message: string, meta?: LogMeta) => {
  try {
    emitConsoleLogInDev(level, message, meta);
    void ipcService.rendererLog.write({ level, message, meta }).catch(error => {
      console.warn('[rendererLogger] failed to forward log to main process', {
        level,
        message,
        meta,
        error,
      });
    });
  } catch (error) {
    console.warn('[rendererLogger] failed to invoke rendererLog.write', {
      level,
      message,
      meta,
      error,
    });
  }
};

export const logger = {
  debug(message: string, meta?: LogMeta) {
    sendLog('debug', message, meta);
  },
  info(message: string, meta?: LogMeta) {
    sendLog('info', message, meta);
  },
  warn(message: string, meta?: LogMeta) {
    sendLog('warn', message, meta);
  },
  error(message: string, meta?: LogMeta) {
    sendLog('error', message, meta);
  },
};
