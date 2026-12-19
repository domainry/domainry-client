import type { IQuickAccessProvider, QuickAccessProviderDescriptor } from './types';

interface ProviderMatch {
  provider: IQuickAccessProvider;
  strippedQuery: string; // 去掉前缀后的查询字符串
  descriptor: QuickAccessProviderDescriptor;
}

export class QuickAccessRegistry {
  private providers = new Map<string, QuickAccessProviderDescriptor>();

  /**
   * 注册 QuickAccessProvider
   */
  register(descriptor: QuickAccessProviderDescriptor): void {
    if (this.providers.has(descriptor.prefix)) {
      console.warn(`Provider with prefix "${descriptor.prefix}" already registered. Overwriting.`);
    }
    this.providers.set(descriptor.prefix, descriptor);
  }

  /**
   * 根据查询字符串获取匹配的 Provider
   * 匹配策略：从查询字符串开头匹配最长前缀
   */
  getProvider(query: string): ProviderMatch | null {
    // 先尝试匹配非空前缀（优先级更高）
    for (const [prefix, descriptor] of this.providers.entries()) {
      if (prefix !== '' && query.startsWith(prefix)) {
        return {
          provider: descriptor.provider,
          strippedQuery: query.slice(prefix.length).trim(),
          descriptor,
        };
      }
    }

    // 如果没有匹配的前缀，使用默认的空前缀 Provider
    const defaultDescriptor = this.providers.get('');
    if (defaultDescriptor) {
      return {
        provider: defaultDescriptor.provider,
        strippedQuery: query,
        descriptor: defaultDescriptor,
      };
    }

    return null;
  }

  /**
   * 获取所有已注册的前缀
   */
  getAllPrefixes(): string[] {
    return Array.from(this.providers.keys());
  }

  /**
   * 检查是否注册了某个前缀
   */
  has(prefix: string): boolean {
    return this.providers.has(prefix);
  }

  /**
   * 取消注册
   */
  unregister(prefix: string): boolean {
    return this.providers.delete(prefix);
  }
}

// 全局单例
export const quickAccessRegistry = new QuickAccessRegistry();
