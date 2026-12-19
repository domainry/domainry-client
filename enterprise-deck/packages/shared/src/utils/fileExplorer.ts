import { FILE_EXPLORER_FILTERED_FILES } from '../constants/fileExplorer.js';

/**
 * 检查文件名是否应该被过滤（与后端 listDirectory 保持一致）
 * @param fileName 文件名
 * @returns true 表示应该过滤，false 表示不过滤
 */
export function shouldFilterFile(fileName: string): boolean {
  return FILE_EXPLORER_FILTERED_FILES.has(fileName);
}
