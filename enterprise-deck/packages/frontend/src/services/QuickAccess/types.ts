import type { ModelTransport } from '../../models/modelTransport';

// Quick Pick 数据项接口
export interface IQuickPickItem {
  id: string; // 唯一标识
  label: string; // 主显示文本
  highlights?: [number, number][]; // 高亮范围
  resource?: string; // 资源路径（文件路径等）
}

// Quick Access 上下文
export interface QuickAccessContext {
  projectId: number;
  projectPath: string;
  workingDir: string;
  transport?: ModelTransport;
}

// Provider 接口
export interface IQuickAccessProvider {
  /**
   * 提供搜索结果
   * @param query 用户输入的查询字符串（不含前缀）
   * @param context 上下文信息
   * @returns Promise<IQuickPickItem[]>
   */
  provide(query: string, context: QuickAccessContext): Promise<IQuickPickItem[]>;

  /**
   * 获取占位符文本
   */
  getPlaceholder(): string;
}

// Provider 描述符（注册信息）
export interface QuickAccessProviderDescriptor {
  prefix: string; // 触发前缀（如 '>' 表示命令，'' 表示文件）
  provider: IQuickAccessProvider; // 提供者实例
  placeholder: string; // 占位符文本
  helpText?: string; // 帮助文本
}
