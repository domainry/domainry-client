import { getExtensionShortcutDefinition } from '../../../../../models/shortcuts';

export const NEW_BROWSER_HINT = getExtensionShortcutDefinition(
  'workbench.detailPanel.newBrowser',
).compactHint;
export const NEW_FILES_HINT = getExtensionShortcutDefinition(
  'workbench.detailPanel.newFiles',
).compactHint;
