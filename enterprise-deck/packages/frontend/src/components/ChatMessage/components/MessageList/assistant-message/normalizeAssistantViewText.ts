import {
  type ManagerTaskResponseContext,
  normalizeManagerTaskResponseText,
} from '@verdent/shared/functions';
import { normalizeAssistantDisplayText } from '../runtimeOnlyDisplayText';

/**
 * Visible assistant text in the feed, including shared text normalization and runtime-only text hiding.
 */
export function normalizeAssistantViewText(
  text: string,
  managerTaskResponseContext?: ManagerTaskResponseContext,
): string {
  const normalized = normalizeAssistantDisplayText(text);
  return managerTaskResponseContext
    ? normalizeManagerTaskResponseText(normalized, managerTaskResponseContext)
    : normalized;
}

export function isAssistantViewTextEmpty(text: string): boolean {
  return !normalizeAssistantViewText(text);
}
