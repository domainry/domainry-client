import type { FileSearchResult } from '@verdent/shared';
import path from 'path-browserify';
import { ipcService } from '../../../services/IPCService';
import type { IQuickAccessProvider, IQuickPickItem, QuickAccessContext } from '../types';

export class FileQuickAccessProvider implements IQuickAccessProvider {
  async provide(query: string, context: QuickAccessContext): Promise<IQuickPickItem[]> {
    try {
      // 调用文件搜索服务
      const fileTransport = context.transport?.file ?? ipcService.file;
      const response = await fileTransport.searchFiles(context.projectId, {
        projectPath: context.workingDir,
        query,
        limit: 100,
        includeDirectories: false,
      });

      // 转换为 QuickPickItem，并调整高亮位置
      return response.result.map((result: FileSearchResult) => {
        const fileName = path.basename(result.path);

        return {
          id: result.path,
          label: fileName,
          resource: result.path,
          highlights: result.highlights,
        };
      });
    } catch (error) {
      console.error('File search failed:', error);
      return [];
    }
  }

  getPlaceholder(): string {
    return 'Search files by name...';
  }
}

// 导出单例
export const fileQuickAccessProvider = new FileQuickAccessProvider();
