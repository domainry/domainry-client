import { quickAccessRegistry } from '../QuickAccessRegistry';
import { fileQuickAccessProvider } from './FileQuickAccessProvider';

/**
 * 注册所有 QuickAccessProvider
 * 应在应用启动时调用
 */
export function registerAllQuickAccessProviders(): void {
  // 注册文件搜索（空前缀 = 默认）
  quickAccessRegistry.register({
    prefix: '',
    provider: fileQuickAccessProvider,
    placeholder: 'Search files',
    helpText: 'Type to search files',
  });

  // 未来可以添加更多 Provider：
  // quickAccessRegistry.register({
  //   prefix: '>',
  //   provider: commandQuickAccessProvider,
  //   placeholder: 'Type a command...',
  //   helpText: 'Run commands',
  // });

  // quickAccessRegistry.register({
  //   prefix: '@',
  //   provider: symbolQuickAccessProvider,
  //   placeholder: 'Go to symbol...',
  //   helpText: 'Search symbols in workspace',
  // });
}
