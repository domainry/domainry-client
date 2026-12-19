import { t } from '@lingui/core/macro';
import { parseManagerTaskCommandReferences } from '@verdent/shared';
import type { ManagerTask } from '@/models/managerTaskUtils';
import type {
  TaskCardArtifact,
  TaskCardArtifactKind,
  TaskCardViewScope,
  TaskSourceKind,
} from './types';

function isToolCallMessage(message: unknown): message is {
  id: string;
  type: 'toolCall';
  toolName?: string;
  toolInput?: { command?: string };
  toolResult?: string;
  childTree?: { messages?: readonly unknown[] };
} {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as { type?: string }).type === 'toolCall'
  );
}

function buildFallbackTaskSnapshot(reference: {
  taskId: string;
  taskSource?: TaskSourceKind;
  projectSource?: TaskSourceKind;
  projectId?: number;
}): ManagerTask {
  return {
    taskId: reference.taskId,
    title: t`Task`,
    projectName: '',
    projectPath: '',
    projectId: reference.projectId,
    projectSource: reference.projectSource ?? reference.taskSource,
    status: 'pending',
  };
}

export function collectTaskCardArtifacts(
  messages: readonly unknown[],
  options: {
    resolveTaskSnapshot: (taskId: string) => ManagerTask | null;
    viewScope: TaskCardViewScope;
  },
): TaskCardArtifact[] {
  const artifacts = new Map<string, TaskCardArtifact>();
  let order = 0;

  const pushArtifact = (
    taskReference: {
      taskId: string;
      taskSource?: TaskSourceKind;
      projectSource?: TaskSourceKind;
      projectId?: number;
    },
    kind: TaskCardArtifactKind,
    sourceMessageId: string,
  ) => {
    const { taskId } = taskReference;
    const normalizedTaskId = taskId.trim();
    if (!normalizedTaskId) return;

    const existing = artifacts.get(normalizedTaskId);
    if (existing) {
      if (existing.kind === 'created' || kind !== 'created') return;

      artifacts.set(normalizedTaskId, {
        ...existing,
        kind: 'created',
      });
      return;
    }

    artifacts.set(normalizedTaskId, {
      taskId: normalizedTaskId,
      kind,
      order: order++,
      sourceMessageId,
      taskSnapshot:
        options.resolveTaskSnapshot(normalizedTaskId) ??
        buildFallbackTaskSnapshot({ ...taskReference, taskId: normalizedTaskId }),
      viewScope: options.viewScope,
    });
  };

  const walk = (nodes: readonly unknown[]) => {
    for (const message of nodes) {
      if (!isToolCallMessage(message)) continue;

      if (message.toolName?.includes('bash')) {
        const command = message.toolInput?.command ?? '';
        if (command) {
          for (const reference of parseManagerTaskCommandReferences(command, message.toolResult)) {
            pushArtifact(reference, reference.kind, message.id);
          }
        }
      }

      if (message.childTree?.messages) {
        walk(message.childTree.messages);
      }
    }
  };

  walk(messages);

  return Array.from(artifacts.values()).sort((a, b) => a.order - b.order);
}
