/**
 * history snapshot 的版本信息。
 *
 * 目的：
 * 1. 保持旧字段 `seq` 继续表示 live stream seq，兼容旧逻辑。
 * 2. 为 ts-agent 路径额外透传 `historyVersion`，只表示 durable history 版本。
 */
export interface SessionHistorySnapshotVersionInput {
  seq: number;
  historyVersion?: number;
}

export interface SessionHistorySnapshotVersionState {
  streamSeq: number;
  historyVersion?: number;
}

export interface ShouldSkipHistorySnapshotParams {
  currentStreamSeq: number;
  currentHistoryVersion?: number;
  snapshotSeq: number;
  snapshotHistoryVersion?: number;
  liveTurnCountAtApply: number;
  snapshotTurnCount: number;
}

interface HistorySnapshotDecision {
  shouldSkip: boolean;
  reason:
    | 'snapshot-history-older'
    | 'same-history-shorter-than-live'
    | 'use-history-version-accept'
    | 'snapshot-stream-older'
    | 'same-stream-shorter-than-live'
    | 'use-stream-seq-accept';
  rule: 'historyVersion' | 'streamSeq';
}

/**
 * 从 snapshot 中拆出“live 流序号”和“durable 历史版本”。
 *
 * 关键约束：
 * 1. `seq` 不能再兼做 durable 版本号。
 * 2. `historyVersion` 只在新路径存在，旧路径仍然可以为空。
 */
export function resolveSnapshotVersionState(
  snapshot: SessionHistorySnapshotVersionInput,
): SessionHistorySnapshotVersionState {
  return {
    streamSeq: snapshot.seq,
    historyVersion: snapshot.historyVersion,
  };
}

/**
 * 判断当前 history snapshot 是否应该被页面跳过。
 *
 * 步骤：
 * 1. 新路径优先按 `historyVersion` 判定 durable 新旧。
 * 2. 旧路径没有 `historyVersion` 时，继续使用老的 `seq` 比较逻辑。
 * 3. 两种路径都保留“同版本但 turn 更短时跳过”的保护，避免旧快照覆盖 live turn。
 */
export function shouldSkipHistorySnapshotApplication(
  params: ShouldSkipHistorySnapshotParams,
): boolean {
  return analyzeHistorySnapshotApplication(params).shouldSkip;
}

/**
 * 解释当前 history snapshot 为什么会被应用或跳过。
 *
 * 目的：
 * 1. 保持真正的“是否跳过”逻辑只定义一份，避免前端诊断日志和实际行为漂移。
 * 2. 让页面在现场复现时能直接看到是 `historyVersion` 规则还是 `streamSeq` 规则生效。
 * 3. 只输出判定原因，不修改任何现有行为。
 */
function analyzeHistorySnapshotApplication(
  params: ShouldSkipHistorySnapshotParams,
): HistorySnapshotDecision {
  const {
    currentStreamSeq,
    currentHistoryVersion,
    snapshotSeq,
    snapshotHistoryVersion,
    liveTurnCountAtApply,
    snapshotTurnCount,
  } = params;

  if (snapshotHistoryVersion !== undefined) {
    if (currentHistoryVersion !== undefined && currentHistoryVersion > snapshotHistoryVersion) {
      return {
        shouldSkip: true,
        reason: 'snapshot-history-older',
        rule: 'historyVersion',
      };
    }

    if (
      currentHistoryVersion !== undefined &&
      currentHistoryVersion === snapshotHistoryVersion &&
      liveTurnCountAtApply > snapshotTurnCount
    ) {
      return {
        shouldSkip: true,
        reason: 'same-history-shorter-than-live',
        rule: 'historyVersion',
      };
    }

    if (currentHistoryVersion !== undefined) {
      return {
        shouldSkip: false,
        reason: 'use-history-version-accept',
        rule: 'historyVersion',
      };
    }
  }

  if (currentStreamSeq > snapshotSeq) {
    return {
      shouldSkip: true,
      reason: 'snapshot-stream-older',
      rule: 'streamSeq',
    };
  }

  if (currentStreamSeq === snapshotSeq && liveTurnCountAtApply > snapshotTurnCount) {
    return {
      shouldSkip: true,
      reason: 'same-stream-shorter-than-live',
      rule: 'streamSeq',
    };
  }

  return {
    shouldSkip: false,
    reason: 'use-stream-seq-accept',
    rule: 'streamSeq',
  };
}
