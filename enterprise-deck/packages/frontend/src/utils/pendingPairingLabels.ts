// Pending pairing 卡片在不同 UI（旧 IMChannelPanel、新 Workbench Sidebar、
// 主区 PendingChannelPairingView）里的标签 / 时间格式辅助函数集中点。
// 抽出的目的：避免在 sidebar 和主区组件里重复抄写同一份 label 计算逻辑。
import type { PendingPairingChannel } from '@/models/GatewayModel';
import { formatDistanceToNow } from './timestampUtils';

export function getPendingChannelPrimaryLabel(channel: PendingPairingChannel): string {
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  const targetLabel = channel.target.displayName ?? channel.target.id;
  return targetLabel && targetLabel !== senderLabel ? targetLabel : senderLabel;
}

export function getPendingChannelSecondaryLabel(channel: PendingPairingChannel): string | null {
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  const targetLabel = channel.target.displayName ?? channel.target.id;
  if (!targetLabel || targetLabel === senderLabel) {
    return null;
  }
  return senderLabel;
}

export function getPendingChannelSourceLabel(channel: PendingPairingChannel): string {
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  return channel.target.displayName ?? channel.target.id;
}

export function formatPendingChannelTime(timestamp?: number): string | null {
  if (!timestamp) {
    return null;
  }
  return formatDistanceToNow(new Date(timestamp));
}
