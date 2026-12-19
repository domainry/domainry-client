import type { DetailRouteMap } from '../types';
import { ExtensionBrowserView } from './views/extension/ExtensionBrowserView';
import { ExtensionEditorView } from './views/extension/ExtensionEditorView';
import { ExtensionKnowledgeView } from './views/extension/ExtensionKnowledgeView';
import { ExtensionLauncherView } from './views/extension/ExtensionLauncherView';
import { ExtensionPulseView } from './views/extension/ExtensionPulseView';
import { ExtensionTerminalView } from './views/extension/ExtensionTerminalView';

export const detailRouteMap: DetailRouteMap = {
  'extension-launcher': ExtensionLauncherView,
  'extension-pulse': ExtensionPulseView,
  'extension-browser': ExtensionBrowserView,
  'extension-editor': ExtensionEditorView,
  'extension-knowledge': ExtensionKnowledgeView,
  'extension-terminal': ExtensionTerminalView,
};
