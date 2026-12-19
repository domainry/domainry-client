/**
 * Dependency Injection Tokens
 * Symbol-based identifiers for FileExplorer services and stores
 */

// File System Services
export const FILE_SERVICE = Symbol.for('FileService');
export const FILE_SYSTEM_PROVIDER = Symbol.for('FileSystemProvider');

// Decoration Services
export const DECORATION_SERVICE = Symbol.for('DecorationService');
export const GIT_DECORATION_PROVIDER = Symbol.for('GitDecorationProvider');

// Explorer Services
export const EXPLORER_SERVICE = Symbol.for('ExplorerService');
export const FILE_EXPLORER_INIT_SERVICE = Symbol.for('FileExplorerInitService');
export const FILE_EXPLORER_CACHE_MANAGER = Symbol.for('FileExplorerCacheManager');

// Stores
export const FILE_EXPLORER_STORE = Symbol.for('FileExplorerStore');
