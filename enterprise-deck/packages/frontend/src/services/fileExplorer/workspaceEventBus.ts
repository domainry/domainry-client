/**
 * Workspace Event Bus
 * 全局事件总线，用于解耦 ProjectModel 和 FileExplorerInitService
 */

import type { IDisposable } from '../../platform/common/events';
import { Emitter } from '../../platform/common/events';

/**
 * Workspace 删除事件数据
 */
export interface WorkspaceDeletedEvent {
  projectId: number;
  workingDir: string;
  workspaceId: string;
}

/**
 * 全局 Workspace 事件总线（单例）
 */
class WorkspaceEventBus {
  private readonly _onWorkspaceDeleted = new Emitter<WorkspaceDeletedEvent>();

  /**
   * 订阅 workspace 删除事件
   */
  onWorkspaceDeleted(listener: (event: WorkspaceDeletedEvent) => void): IDisposable {
    return this._onWorkspaceDeleted.event(listener);
  }

  /**
   * 触发 workspace 删除事件
   */
  fireWorkspaceDeleted(event: WorkspaceDeletedEvent): void {
    this._onWorkspaceDeleted.fire(event);
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this._onWorkspaceDeleted.dispose();
  }
}

// 导出全局单例
export const workspaceEventBus = new WorkspaceEventBus();
