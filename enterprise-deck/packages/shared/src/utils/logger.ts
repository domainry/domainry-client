import debug from 'debug';

export type LoggerLevel = 'debug' | 'info' | 'warn' | 'error';
export type LoggerMetadata = Record<string, unknown>;

export interface LoggerLike {
  log(level: string, message: string, metadata?: LoggerMetadata): void;
}

export interface LoggerManagerLike {
  isInitialized(): boolean;
  initialize(): void;
  getLogger(): LoggerLike;
}

export interface StandardLogger {
  (message: string, ...args: unknown[]): void;
  log(message: string, ...args: unknown[]): void;
  debug(message: string, ...args: unknown[]): void;
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
  upload(
    level: Exclude<LoggerLevel, 'debug'>,
    target: string,
    message: string,
    metadata?: LoggerMetadata,
  ): void;
}

export type LoggerFactory = (namespace: string) => StandardLogger;

let loggerFactory: LoggerFactory | null = null;
const fallbackLoggers = new Map<string, StandardLogger>();
const LEGACY_LEVEL_PREFIX_PATTERN = /^(debug|info|warn|error):\s*/i;
const LEVEL_COLORS: Partial<Record<LoggerLevel, string>> = {
  debug: '\x1b[2;90m',
  info: '\x1b[32m',
  warn: '\x1b[33m',
  error: '\x1b[91m',
};
const LEVEL_BODY_COLORS: Partial<Record<LoggerLevel, string>> = {
  debug: '\x1b[2;90m',
  info: '\x1b[2m',
  warn: '\x1b[33m',
  error: '\x1b[91m',
};
const COLOR_RESET = '\x1b[0m';

function resolveDefaultLevel(message: string): { level: LoggerLevel; message: string } {
  const match = message.match(LEGACY_LEVEL_PREFIX_PATTERN);
  if (!match) {
    return { level: 'info', message };
  }

  return {
    level: match[1].toLowerCase() as LoggerLevel,
    message: message.slice(match[0].length),
  };
}

function formatArgs(message: string, args: unknown[]): string {
  let result = message;
  let index = 0;
  result = result.replace(/%[Oodsjf]/g, match => {
    if (index >= args.length) return match;
    const value = args[index++];
    if (match === '%O' || match === '%o' || match === '%j') {
      return stringifyLogValue(value);
    }
    return String(value);
  });

  const rest = args.slice(index);
  if (rest.length > 0) {
    result += ` ${rest.map(stringifyLogValue).join(' ')}`;
  }
  return result;
}

function shouldColorConsoleOutput(): boolean {
  if (typeof process === 'undefined') {
    return false;
  }
  if (process.env.NO_COLOR !== undefined) {
    return false;
  }
  return process.env.FORCE_COLOR !== undefined || Boolean(process.stderr.isTTY);
}

function formatLevelPrefix(level: LoggerLevel): string {
  const prefix = `${level}:`;
  if (!shouldColorConsoleOutput()) {
    return prefix;
  }
  const color = LEVEL_COLORS[level];
  return color ? `${color}${prefix}${COLOR_RESET}` : prefix;
}

function formatLogBody(level: LoggerLevel, message: string): string {
  const color = LEVEL_BODY_COLORS[level];
  if (!color || !shouldColorConsoleOutput()) {
    return message;
  }
  return `${color}${message}${COLOR_RESET}`;
}

function stringifyLogValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return value.stack ?? value.message;
  }
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function createFallbackLogger(namespace: string): StandardLogger {
  const cached = fallbackLoggers.get(namespace);
  if (cached) {
    return cached;
  }

  const log = debug(namespace);

  function write(level: LoggerLevel, message: string, args: unknown[]): void {
    const formatted = formatArgs(message, args);
    log(`${formatLevelPrefix(level)} ${formatLogBody(level, formatted)}`);
  }

  const logger = ((message: string, ...args: unknown[]) => {
    const resolved = resolveDefaultLevel(message);
    write(resolved.level, resolved.message, args);
  }) as StandardLogger;
  logger.log = (message, ...args) => {
    const resolved = resolveDefaultLevel(message);
    write(resolved.level, resolved.message, args);
  };
  logger.debug = (message, ...args) => write('debug', message, args);
  logger.info = (message, ...args) => write('info', message, args);
  logger.warn = (message, ...args) => write('warn', message, args);
  logger.error = (message, ...args) => write('error', message, args);
  logger.upload = (level, target, message, metadata) => {
    write(level, '[%s] %s %O', [target, message, metadata ?? {}]);
  };

  fallbackLoggers.set(namespace, logger);
  return logger;
}

function getLogger(namespace: string): StandardLogger {
  return (loggerFactory ?? createFallbackLogger)(namespace);
}

export function createLogger(namespace: string): StandardLogger {
  const logger = ((message: string, ...args: unknown[]) => {
    const resolved = resolveDefaultLevel(message);
    getLogger(namespace)[resolved.level](resolved.message, ...args);
  }) as StandardLogger;
  logger.log = (message, ...args) => {
    const resolved = resolveDefaultLevel(message);
    getLogger(namespace)[resolved.level](resolved.message, ...args);
  };
  logger.debug = (message, ...args) => getLogger(namespace).debug(message, ...args);
  logger.info = (message, ...args) => getLogger(namespace).info(message, ...args);
  logger.warn = (message, ...args) => getLogger(namespace).warn(message, ...args);
  logger.error = (message, ...args) => getLogger(namespace).error(message, ...args);
  logger.upload = (level, target, message, metadata) =>
    getLogger(namespace).upload(level, target, message, metadata);
  return logger;
}

export function setLoggerFactory(factory: LoggerFactory | null): void {
  loggerFactory = factory;
}

export function getLoggerFactory(): LoggerFactory | null {
  return loggerFactory;
}

export default createLogger;
