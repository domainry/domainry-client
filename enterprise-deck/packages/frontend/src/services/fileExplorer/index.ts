/**
 * FileExplorer Services Registration
 * 导入所有服务以确保 @Injectable 装饰器被执行
 */

// Platform Services (必须先导入基础服务)
import { FileService } from '../../platform/services/fileService';

// Stores
import { FileExplorerStore } from '../../models/fileExplorer/FileExplorerStore';

// Decoration Services
import { GitDecorationProvider } from './gitDecorationProvider';

// Business Services
import { FileExplorerCacheManager } from './cacheManager';
import { ExplorerService } from './explorerService';
import { FileExplorerInitService } from './initService';

// Adapters
import { ArboristAdapter } from '../../adapters/fileExplorer';

const registeredServices = [
  FileService,
  FileExplorerStore,
  GitDecorationProvider,
  ExplorerService,
  FileExplorerInitService,
  FileExplorerCacheManager,
  ArboristAdapter,
];

/**
 * 导出所有服务以确保装饰器被执行
 * 这些服务会在模块加载时自动注册到 service-store-sdk
 */
export {
  // Adapters
  ArboristAdapter,
  // Business
  ExplorerService,
  FileExplorerCacheManager,
  FileExplorerInitService,
  // Stores
  FileExplorerStore,
  // Platform
  FileService,
  // Decorations
  GitDecorationProvider,
};

export function ensureFileExplorerServicesRegistered(): void {
  // 通过遍历引用服务构造函数，避免构建阶段被摇树优化
  // 同时确保所有装饰器都被执行
  for (const serviceCtor of registeredServices) {
    if (!serviceCtor) {
      throw new Error('FileExplorer 服务注册失败');
    }
  }

  // 额外确保：直接引用类以触发装饰器
  // 这是为了解决某些情况下装饰器可能未执行的问题
  void FileService;
  void FileExplorerStore;
  void GitDecorationProvider;
  void ExplorerService;
  void FileExplorerInitService;
  void FileExplorerCacheManager;
  void ArboristAdapter;
}
