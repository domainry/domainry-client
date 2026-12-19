import { isSubPath } from '@/utils/filePath';
import { logEditorPanelClick } from '@/components/MonacoDiffViewer/logEditorPanel';
import { logCodeClick } from '@/components/ChatMessage/components/cards/logCode';
import { t } from '@lingui/core/macro';
import type { TurnBoundaryId, UserMessageBody } from '@verdent/shared';
import { isAbsolute } from 'path-browserify';
import { ProjectModel } from '../../../models/ProjectModel';
import { createTabContextFromProject } from '../../../utils/createTabContext';

/**
 * Extract plain text from message content (from ProseMirror JSON format)
 */
function extractTextFromMessage(message: UserMessageBody): string {
  const content = message.content;
  if (!content || !Array.isArray(content)) return '';

  let text = '';
  for (const node of content) {
    if (node.type === 'paragraph' && node.content) {
      for (const inline of node.content) {
        if (inline.type === 'text' && inline.text) {
          text += inline.text;
        }
      }
      text += ' ';
    }
  }

  return text.trim();
}

/**
 * Generate display name for changes tab
 * Format: "Diff: {message preview}" or "Task Changes: {session name}"
 */
export function generateChangesDisplayName(
  messageId: TurnBoundaryId | undefined,
  project: ProjectModel,
): string {
  const session = project.activeSession;
  if (!session) {
    return t`Changes`;
  }

  // For "Entire Conversation" (no messageId) - use session name
  if (!messageId) {
    return session.name ? `${t`Task Changes:`} ${session.name}` : t`Changes`;
  }

  // Find the user message before this messageId
  const messages = session.chatTurns;
  const targetIndex = messages.findIndex(turn => turn.userMessageId === messageId);

  if (targetIndex > 0) {
    // Look backwards for the most recent user message
    for (let i = targetIndex - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.userMessage) {
        const text = extractTextFromMessage(msg.userMessage);
        if (text) {
          // Truncate to 25 characters
          const preview = text.length > 25 ? `${text.slice(0, 25)}...` : text;
          return `${t`Step Changes:`} ${preview}`;
        }
        break;
      }
    }
  }

  // Fallback
  return `${t`Changes #`}${messageId}`;
}

export interface LineRangeInfo {
  startLine: number;
  endLine?: number;
}

/**
 * 解析各种格式的行范围，返回起始/结束行
 * 支持：10、10-20、L10、L10-L20、#10、#10-20、10,20、10:5、10..20、10...20
 */
export function parseLineRange(lineRange: string): LineRangeInfo | undefined {
  // Remove common prefixes
  const cleanRange = lineRange
    .replace(/^L/i, '') // Remove L prefix (GitHub style: L10, L10-L20)
    .replace(/^#/, '') // Remove # prefix (#10, #10-20)
    .trim();

  // Pattern 1: Single number or range with dash (10, 10-20)
  const dashMatch = cleanRange.match(/^(\d+)(?:[-](\d+))?$/);
  if (dashMatch) {
    const startLine = parseInt(dashMatch[1], 10);
    const endLine = dashMatch[2] ? parseInt(dashMatch[2], 10) : undefined;
    return { startLine, endLine };
  }

  // Pattern 2: Range with comma (10,20)
  const commaMatch = cleanRange.match(/^(\d+),(\d+)$/);
  if (commaMatch) {
    return {
      startLine: parseInt(commaMatch[1], 10),
      endLine: parseInt(commaMatch[2], 10),
    };
  }

  // Pattern 3: Range with dots (10..20, 10...20)
  const dotsMatch = cleanRange.match(/^(\d+)\.\.\.?(\d+)$/);
  if (dotsMatch) {
    return {
      startLine: parseInt(dotsMatch[1], 10),
      endLine: parseInt(dotsMatch[2], 10),
    };
  }

  // Pattern 4: Colon-separated (10:5 -> line:column)，视为单行跳转
  const colonMatch = cleanRange.match(/^(\d+):(\d+)$/);
  if (colonMatch) {
    return { startLine: parseInt(colonMatch[1], 10) };
  }

  // Pattern 5: Just extract first number from any format
  const anyNumberMatch = cleanRange.match(/(\d+)/);
  if (anyNumberMatch) {
    return { startLine: parseInt(anyNumberMatch[1], 10) };
  }

  return undefined;
}

/**
 * Handle file click in DiffLens and CodeReview cards
 * Opens the file in diff tab and navigates to the specified line
 */
export function createFileClickHandler(
  project: ProjectModel,
  messageId: number,
  fromCheckpointId?: string | null,
  toCheckpointId?: string | null,
) {
  return (filePath: string, lineRange?: string) => {
    // Extract file path and line numbers
    const cleanPath = filePath.replace(/^[+~-]\s*/, '');

    // Parse line range
    const lineRangeInfo = lineRange ? parseLineRange(lineRange) : undefined;
    const targetLine = lineRangeInfo?.startLine;
    const targetLineEnd = lineRangeInfo?.endLine;

    // Check if it's an absolute path and validate it's within project bounds
    if (isAbsolute(cleanPath)) {
      // Get the effective project path
      const activeSession = project?.activeSession;
      const effectiveProjectPath = activeSession?.workingDir || project?.path;

      if (effectiveProjectPath && !isSubPath(cleanPath, effectiveProjectPath)) {
        // File is outside the project - don't attempt to open in diff view
        console.warn('File outside project directory, skipping:', cleanPath);
        return;
      }
    }

    // Open changes in editor and navigate to file
    const sessionId = project.activeSession?.id;
    if (sessionId && fromCheckpointId && toCheckpointId) {
      logEditorPanelClick({ page: 'step_changes', target: 'open_in_editor' });
      logCodeClick({ session: project.activeSession, project }, 'open_in_editor');
      const displayName = generateChangesDisplayName(messageId, project);
      const context = createTabContextFromProject(project);
      project.activeSessionLayout.openChangesInEditor(
        sessionId,
        context,
        fromCheckpointId,
        toCheckpointId,
        cleanPath,
        targetLine,
        displayName,
        targetLineEnd,
        { fileTreeVisible: false },
      );
    }
  };
}
