/**
 * Platform detection utilities
 */

/**
 * Detect if the current platform is macOS
 */
export const isMac = (): boolean => {
  if (typeof window !== 'undefined' && window.verdentEnv?.platform) {
    return window.verdentEnv.platform === 'darwin';
  }

  if (typeof navigator !== 'undefined') {
    const userAgent = navigator.userAgent?.toLowerCase() ?? '';
    const platform = navigator.platform?.toLowerCase() ?? '';
    if (platform.includes('mac')) {
      return true;
    }
    return /mac|iphone|ipad|ipod/.test(userAgent);
  }

  if (typeof process !== 'undefined' && typeof process.platform === 'string') {
    return process.platform === 'darwin';
  }

  return false;
};

/**
 * Keyboard shortcut modifier states with platform-aware primary key
 */
export interface PlatformShortcutModifiers {
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
}

/**
 * Normalize modifier keys across platforms to align with VSCode behaviour
 */
export const getPlatformShortcutModifiers = (event: KeyboardEvent): PlatformShortcutModifiers => {
  const mac = isMac();

  return {
    // Mac 上将 Command 视为主修饰键，其他平台保持 Ctrl
    ctrl: mac ? event.metaKey : event.ctrlKey,
    meta: event.metaKey,
    shift: event.shiftKey,
  };
};

/**
 * Detect if the current platform is Windows
 */
export const isWindows = (): boolean => {
  return window.verdentEnv?.platform === 'win32';
};

/**
 * Detect if the current platform is Linux
 */
export const isLinux = (): boolean => {
  return window.verdentEnv?.platform === 'linux';
};

/**
 * Get the current platform name
 */
export const getPlatform = (): 'mac' | 'windows' | 'linux' | 'unknown' => {
  if (isMac()) return 'mac';
  if (isWindows()) return 'windows';
  if (isLinux()) return 'linux';
  return 'unknown';
};

/**
 * Detect if the current platform is macOS x64
 */
export const isMacX64 = (): boolean => {
  if (!isMac()) return false;
  return window.verdentEnv?.arch === 'x64';
};

/**
 * Detect if the current platform is Apple Silicon (ARM64)
 */
export const isAppleSilicon = (): boolean => {
  return window.verdentEnv?.isAppleSilicon ?? false;
};
