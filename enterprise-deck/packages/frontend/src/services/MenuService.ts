import { NativeMenuItem } from '@verdent/main/types';
import { ipcEvent, ipcService } from './IPCService';

export interface NativeMenuItemWithHandler extends NativeMenuItem {
  onClick: () => void;
}

/**
 * MenuService 统一管理原生菜单的生命周期
 *
 * 主要功能：
 * - 在展开菜单时收集 onClick 映射关系
 * - 自动设置事件监听器来处理菜单项点击
 * - 在菜单关闭时自动清理监听器和映射
 *
 * 使用示例：
 * ```typescript
 * await menuService.showMenu(
 *   'my-context-menu', // scope: 唯一标识
 *   [
 *     {
 *       label: '复制',
 *       command: 'copy',
 *       accelerator: 'CmdOrCtrl+C',
 *       onClick: () => console.log('复制'),
 *     },
 *     {
 *       label: '粘贴',
 *       command: 'paste',
 *       enabled: true,
 *       onClick: () => console.log('粘贴'),
 *     },
 *   ],
 *   { x: event.clientX, y: event.clientY }
 * );
 * ```
 */
class MenuService {
  // 存储每个 scope 的 onClick 映射
  private handlerMaps = new Map<string, Map<string, () => void>>();
  // 存储每个 scope 的事件监听器清理函数
  private disposers = new Map<string, Array<() => void>>();

  constructor() {}

  async showMenu(
    scope: string,
    items: NativeMenuItemWithHandler[],
    position?: { x: number; y: number },
  ): Promise<void> {
    // 如果该 scope 已有监听器，先清理
    this.cleanup(scope);

    // 创建 onClick 映射
    const handlerMap = new Map<string, () => void>();
    const nativeItems: NativeMenuItem[] = items.map(item => {
      const { onClick, ...nativeItem } = item;
      handlerMap.set(item.command, onClick);
      return nativeItem;
    });
    this.handlerMaps.set(scope, handlerMap);

    // 设置事件监听器
    const disposers: Array<() => void> = [];

    // 监听菜单项点击事件
    const onMenuItemClicked = ipcEvent.on(
      'client:menu-item-clicked',
      (_event, menuScope, command) => {
        if (menuScope === scope) {
          const handler = handlerMap.get(command);
          if (handler) {
            handler();
          }
        }
      },
    );
    disposers.push(onMenuItemClicked);

    // 监听菜单关闭事件
    const onMenuClosed = ipcEvent.on('client:menu-closed', (_event, menuScope) => {
      if (menuScope === scope) {
        this.cleanup(scope);
      }
    });
    disposers.push(onMenuClosed);

    this.disposers.set(scope, disposers);

    // 调用主进程显示菜单
    await ipcService.client.showMenu({
      scope,
      items: nativeItems,
      position,
    });
  }

  private cleanup(scope: string): void {
    // 清理事件监听器
    const disposers = this.disposers.get(scope);
    if (disposers) {
      disposers.forEach(dispose => dispose());
      this.disposers.delete(scope);
    }

    // 清理 onClick 映射
    this.handlerMaps.delete(scope);
  }

  // 清理所有监听器（用于组件卸载或服务销毁时）
  dispose(): void {
    for (const scope of this.disposers.keys()) {
      this.cleanup(scope);
    }
  }
}

export const menuService = new MenuService();
