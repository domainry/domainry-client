// Workbench 类型契约
// ==========================================================================
// 唯一事实源：MainRoute / DetailRoute 联合本身。
// 新增一种视图时：
//   1. 在对应联合里加一支（例如 `| { kind: 'skills' }`）
//   2. TS 会立刻在 `MainRouteMap` / `DetailRouteMap` 报错缺了对应 kind
//   3. 去 MainView/mainRouteMap.ts（或 DetailView/detailRouteMap.ts）补上新视图组件即可
// 其他所有类型都从联合派生，不用改。
// --------------------------------------------------------------------------

import type { UserMessageBody } from '@verdent/shared';
import type { ComponentType } from 'react';
import type { ProjectRef, ProjectSourceKind } from '../../models/projectSource';
import type { PreviewNavigationRequest } from '../../models/workbenchNavigation';
import type { WorkbenchModel } from './WorkbenchModel';

// ---- MainRoute（中栏要显示什么） ---------------------------------------------

/**
 * 事实源：中栏可能呈现的所有“路由”形态，判别字段是 `kind`。
 * 新增视图就往这个联合里加一支。
 */
export type MainRoute =
  | {
      kind: 'new-task';
      projectId?: number;
      workspaceId?: string;
      projectSource?: ProjectSourceKind;
    }
  | {
      kind: 'manager-session';
      id: string;
      messageId?: number;
      channelId?: string | null;
    }
  | {
      kind: 'project-task';
      // -1 (`PENDING_PROJECT_ID`) 表示 project 尚未创建（仅空 project 路径）。
      projectId: number;
      projectSource?: ProjectSourceKind;
      // 'pending:<uuid>' 表示 session 尚未持久化；hydrate 后会被替换为真实 sessionId。
      taskId: string;
      workspaceId?: string;
      // 以下两个字段仅在 pending 阶段有值；hydrate 完成后整体清空。
      pendingMessage?: UserMessageBody;
      pendingImagesCount?: number;
    }
  | { kind: 'skills'; catalogTab?: 'recommended' | 'installed' }
  | { kind: 'manager-team' }
  | { kind: 'im-channel-empty' }
  | {
      kind: 'integration';
      projectRef?: ProjectRef;
      catalogTab?: 'recommended' | 'installed';
    }
  | { kind: 'automations' }
  | { kind: 'artifacts' }
  | { kind: 'knowledge-bases'; deepLink?: string }
  | { kind: 'enterprise' }
  | { kind: 'agent-factory' }
  | { kind: 'saas-integrations' }
  | { kind: 'usage-report' }
  | { kind: 'channel-setup'; channelType: string; managerSessionId?: string }
  | {
      kind: 'pending-pairing';
      // pending pairing 卡片的临时 id（来自 GatewayModel.addPendingPairing 生成）。
      pendingId: string;
      // 配对成功后用于在 workspace.sessions 中定位对应 channel session 的兜底信息。
      // 这些字段在点击时一次性塞入路由 payload，避免 PendingPairingView 兜底跳转
      // 时还要依赖 GatewayModel 的临时字段。
      channelType: string;
      senderId: string;
      targetId: string;
    };

/**
 * 所有合法的 main route kind 字符串字面量联合，例如 `'home' | 'manager-session' | ...`。
 * 主要用在泛型约束：`<K extends MainRouteKind>`。
 */
export type MainRouteKind = MainRoute['kind'];

/**
 * “给我 kind = K 的那一支 MainRoute”。
 * 例：`MainRouteOf<'project-task'>` = `{ kind: 'project-task'; projectId: number; taskId: string }`。
 * 封装 `Extract<MainRoute, { kind: K }>`，取个业务名字，让签名更好读。
 */
export type MainRouteOf<K extends MainRouteKind> = Extract<MainRoute, { kind: K }>;

/**
 * 一个中栏视图组件的类型。泛型参数 K 决定它只处理 `kind === K` 的那一支 MainRoute，
 * 这样组件内部拿到的 `route` 是精确窄化过的（不需要手工 `if (route.kind === ...)`）。
 *
 * 用法：
 *   export const ProjectTaskView: MainRouteView<'project-task'> = ({ route, model }) => {
 *     route.projectId; // ✅ TS 知道这里一定有
 *   }
 */
export type MainRouteView<K extends MainRouteKind> = ComponentType<{
  route: MainRouteOf<K>;
  model: WorkbenchModel;
}>;

/**
 * 路由 → 组件 的静态查找表类型。
 * 必须覆盖 `MainRouteKind` 的每一个值 —— 漏一个 TS 直接编译失败。
 * 实际 map 见 `MainView/mainRouteMap.ts`。
 */
export type MainRouteMap = { [K in MainRouteKind]: MainRouteView<K> };

// ---- DetailRoute（右栏要显示什么） ----------------------------------------
// 同构设计：和 MainRoute 一套，只是面向右栏。右栏还多一个“关闭”语义，
// 用 `WorkbenchModel.activeDetailRoute: DetailRoute | null` 的 null 表达，不混进联合里。

/**
 * 事实源：右栏可能呈现的所有路由形态。新增右栏视图就往这里加一支。
 */
export type DetailRoute =
  | { kind: 'extension-launcher' }
  | { kind: 'extension-pulse' }
  | { kind: 'extension-longrun-pulse'; sessionId?: string }
  | {
      kind: 'extension-browser';
      url?: string;
      resourceKey?: string;
      nonce?: number;
      title?: string;
      routes?: Array<{ path: string; label: string }>;
      projectId?: number;
      projectSource?: ProjectSourceKind;
      /** True while a stopped Cloud preview is being restored. */
      previewPending?: boolean;
      /** Set when the current Cloud preview recovery attempt failed. */
      previewError?: string;
      sourceDocument?: PreviewNavigationRequest['sourceDocument'];
      /**
       * Manager session this browser surface is scoped to. When present the
       * browser tab set is isolated per manager session (scope key
       * `projectId::managerSessionId`) and must NOT fall back to the globally
       * active project. Set by `openMain` for manager-session routes.
       */
      managerSessionId?: string;
    }
  | {
      kind: 'extension-editor';
      projectId?: number;
      projectSource?: ProjectSourceKind;
      workspaceId?: string;
      standalone?: boolean;
      fileTreeVisible?: boolean;
      leftPanelTab?: 'explorer' | 'git' | 'search';
      editorMode?: 'files' | 'subagent';
    }
  | {
      kind: 'extension-terminal';
      projectId?: number;
      projectSource?: ProjectSourceKind;
      workspaceId?: string;
      tabId?: string;
    }
  | {
      kind: 'extension-knowledge';
      deepLink: string;
      title: string;
    };

/** All extension-family route kinds. */
export type ExtensionRouteKind =
  | 'extension-launcher'
  | 'extension-pulse'
  | 'extension-longrun-pulse'
  | 'extension-browser'
  | 'extension-editor'
  | 'extension-terminal'
  | 'extension-knowledge';

/** 所有合法的 detail route kind，用于泛型约束。 */
export type DetailRouteKind = DetailRoute['kind'];

/** “给我 kind = K 的那一支 DetailRoute”。用法同 `MainRouteOf<K>`。 */
export type DetailRouteOf<K extends DetailRouteKind> = Extract<DetailRoute, { kind: K }>;

/**
 * 一个右栏视图组件的类型。props 包含窄化后的 `route` 和 `model`。
 *
 * 用法：
 *   export const TaskDetailView: DetailRouteView<'task-detail'> = ({ route }) => {
 *     route.kind; // ✅
 *   }
 */
export type DetailRouteView<K extends DetailRouteKind> = ComponentType<{
  route: DetailRouteOf<K>;
  model: WorkbenchModel;
}>;

/**
 * 右栏视图的静态查找表类型，必须覆盖 `DetailRouteKind` 每一个值。
 * 实际 map 见 `DetailView/detailRouteMap.ts`。
 */
// Historical Cloud Pulse routes can be parsed, but have no registered renderer.
export type DetailRouteMap = {
  [K in Exclude<DetailRouteKind, 'extension-longrun-pulse'>]: DetailRouteView<K>;
} & { 'extension-longrun-pulse'?: never };
