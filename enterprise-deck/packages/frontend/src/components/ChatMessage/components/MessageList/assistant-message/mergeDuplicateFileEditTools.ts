import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
} from '@verdent/shared';

type WorkingTreeMessage = AgentWorkingTreeData['messages'][number];
type FileEditToolMessage = AgentWorkingTreeToolCallMessage<'file_edit'>;

interface FileEditFragment {
  filePath: string;
  modified: string;
  original: string;
}

const MERGE_BOUNDARY = '\n__VERDENT_MERGED_FILE_EDIT_BOUNDARY__\n';

function getFileEditFragment(message: WorkingTreeMessage): FileEditFragment | null {
  if (message.type !== 'toolCall' || message.toolName !== 'file_edit' || !message.toolInput) {
    return null;
  }

  const input = message.toolInput as {
    file_path?: unknown;
    new_string?: unknown;
    old_string?: unknown;
  };
  if (
    typeof input.file_path !== 'string' ||
    typeof input.old_string !== 'string' ||
    typeof input.new_string !== 'string'
  ) {
    return null;
  }

  return {
    filePath: input.file_path,
    original: input.old_string,
    modified: input.new_string,
  };
}

export function mergeDuplicateFileEditTools(
  messages: AgentWorkingTreeData['messages'],
): AgentWorkingTreeData['messages'] {
  const fragmentsByPath = new Map<
    string,
    Array<{ fragment: FileEditFragment; index: number; message: FileEditToolMessage }>
  >();

  messages.forEach((message, index) => {
    const fragment = getFileEditFragment(message);
    if (!fragment) return;

    const entries = fragmentsByPath.get(fragment.filePath) ?? [];
    entries.push({
      fragment,
      index,
      message: message as FileEditToolMessage,
    });
    fragmentsByPath.set(fragment.filePath, entries);
  });

  const mergedByLastIndex = new Map<number, FileEditToolMessage>();
  const hiddenIndexes = new Set<number>();

  for (const entries of fragmentsByPath.values()) {
    if (entries.length < 2) continue;

    const lastEntry = entries[entries.length - 1];
    for (const entry of entries.slice(0, -1)) {
      hiddenIndexes.add(entry.index);
    }

    mergedByLastIndex.set(lastEntry.index, {
      ...lastEntry.message,
      toolInput: {
        ...lastEntry.message.toolInput,
        file_path: lastEntry.fragment.filePath,
        old_string: entries.map(entry => entry.fragment.original).join(MERGE_BOUNDARY),
        new_string: entries.map(entry => entry.fragment.modified).join(MERGE_BOUNDARY),
      },
    });
  }

  if (hiddenIndexes.size === 0) {
    return messages;
  }

  return messages.flatMap((message, index) => {
    if (hiddenIndexes.has(index)) return [];
    return [mergedByLastIndex.get(index) ?? message];
  });
}
