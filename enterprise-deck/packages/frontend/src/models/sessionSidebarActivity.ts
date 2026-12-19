import type { SessionSidebarSnapshot } from '@verdent/main/types';

/**
 * IM channel 列表排序专用毫秒时间戳：只使用主进程下发的 snapshot，
 * 不使用本地 chatTurns、runStartedAt、createdAt，避免仅点进会话加载历史时顺序抖动。
 */
export function getGatewayChannelListSortMs(
  snapshot: SessionSidebarSnapshot | null | undefined,
): number {
  return snapshot?.previewTimestamp ?? 0;
}

export function resolveSessionSidebarActivityTimestamp(
  snapshot: SessionSidebarSnapshot | null,
  runStartedAt: Date | null | undefined,
  createdAt: Date | null | undefined,
): number {
  return snapshot?.previewTimestamp ?? runStartedAt?.getTime() ?? createdAt?.getTime() ?? 0;
}
