/**
 * Shared subagent-editor routing rules used by both the Desktop and Cloud
 * Workbench models. Keep these pure (no shell assumptions) so each shell's
 * `openDetail` applies identical subagent semantics:
 *
 * - a subagent editor is an `extension-editor` detail route whose payload
 *   carries `editorMode === 'subagent'`;
 * - it owns a dedicated detail tab id so it never collides with the plain
 *   files editor tab;
 * - its payload is transient and must never enter the per-kind payload cache
 *   (localStorage restore would otherwise reopen a dead subagent pane).
 */

export const SUBAGENT_EDITOR_MODE = 'subagent';

/** Detail tab id for the subagent editor (`extension-editor` + subagent mode). */
export const SUBAGENT_EDITOR_DETAIL_TAB_ID = 'extension-editor:subagent';

export function isSubagentEditorPayload(
  payload: Record<string, unknown> | undefined,
): boolean {
  return payload?.editorMode === SUBAGENT_EDITOR_MODE;
}

/**
 * Whether an `openDetail` payload may be remembered in the per-kind payload
 * cache. Subagent editor payloads are one-shot open commands and must be
 * skipped.
 */
export function shouldCacheExtensionEditorPayload(
  payload: Record<string, unknown>,
): boolean {
  return !isSubagentEditorPayload(payload);
}
