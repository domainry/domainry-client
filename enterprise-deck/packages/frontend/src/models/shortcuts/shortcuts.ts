import { t } from '@lingui/core/macro';
import { isMac } from '../../utils/platform';

export const getAvailableShortcuts = () => ({
  'workbench.terminal.toggle': t`Terminal Panel`,
  'workbench.terminal.new': t`New terminal`,
  'workbench.sidebar.toggle': t`Sidebar`,
  'workbench.detailPanel.toggle': t`Detail`,
  'workbench.detailPanel.newFiles': t`New files tab`,
  'workbench.detailPanel.newBrowser': t`New browser tab`,
  'workbench.leftPanel.explorer.show': t`Explorer`,
  'workbench.leftPanel.git.show': t`Source Control`,
  'workbench.leftPanel.search.show': t`Search`,
  'workbench.chatPanel.chatbox.togglePlanMode': t`Plan Mode`,
  'workbench.chatPanel.chatbox.switchAIModel': t`Switch AI model`,
  'workbench.task.new': t`New task`,
  'workbench.action.quickOpen': t`Quick Open`,
  'workbench.action.globalSearch': t`Search`,
  'workbench.feed.search': t`Search Conversation`,
  'workbench.selection.addToChat': t`Add Selection to Chat`,
  'workbench.editor.goBack': t`Go back`,
  'workbench.editor.goForward': t`Go forward`,
  'workbench.git.commit': t`Commit Changes`,
});

export type ShortcutCommand = keyof ReturnType<typeof getAvailableShortcuts>;

export type ShortcutContext =
  | 'chatPanelFocused'
  | 'mainAgentChatboxFocused'
  | 'agentModelSelectorFocused'
  | 'terminalPanelFocused'
  | 'projectWorkspaceActive'
  | 'hasTextSelection'
  | 'gitCommitFocused';

export interface ShortcutKeyBinding {
  command: ShortcutCommand;
  key: string | string[];
  when?: string;
}

const mac = isMac();

const EXTENSION_SHORTCUT_SPECS = [
  { command: 'workbench.detailPanel.newFiles', key: 'f' },
  { command: 'workbench.detailPanel.newBrowser', key: 'b' },
] as const;

export type ExtensionShortcutCommand = (typeof EXTENSION_SHORTCUT_SPECS)[number]['command'];

export interface ExtensionShortcutDefinition {
  command: ExtensionShortcutCommand;
  key: string;
  compactHint: string;
}

export function getExtensionShortcutDefinitions(
  isMacPlatform: boolean,
): ExtensionShortcutDefinition[] {
  const bindingPrefix = isMacPlatform ? 'cmd+alt+' : 'ctrl+alt+';
  const hintPrefix = isMacPlatform ? '⌥⌘' : 'Ctrl+Alt+';

  return EXTENSION_SHORTCUT_SPECS.map(({ command, key }) => ({
    command,
    key: `${bindingPrefix}${key}`,
    compactHint: `${hintPrefix}${key.toUpperCase()}`,
  }));
}

const extensionShortcutDefinitions = getExtensionShortcutDefinitions(mac);

export function getExtensionShortcutDefinition(
  command: ExtensionShortcutCommand,
): ExtensionShortcutDefinition {
  const definition = extensionShortcutDefinitions.find(item => item.command === command);
  if (!definition) {
    throw new Error(`Unknown extension shortcut command: ${command}`);
  }
  return definition;
}

// 此处不要使用 mod 别名, key 会存储到文件中
export const defaultShortcuts: ShortcutKeyBinding[] = [
  { command: 'workbench.terminal.toggle', key: [mac ? 'cmd+j' : 'ctrl+j', 'ctrl+`'] },
  { command: 'workbench.sidebar.toggle', key: mac ? 'cmd+b' : 'ctrl+b' },
  { command: 'workbench.detailPanel.toggle', key: mac ? 'cmd+shift+b' : 'ctrl+shift+b' },
  { command: 'workbench.action.globalSearch', key: mac ? 'cmd+k' : 'ctrl+k' },
  ...extensionShortcutDefinitions.map(({ command, key }) => ({ command, key })),
  { command: 'workbench.leftPanel.explorer.show', key: mac ? 'cmd+shift+e' : 'ctrl+shift+e' },
  {
    command: 'workbench.leftPanel.git.show',
    key: mac ? ['cmd+shift+g', 'ctrl+shift+g'] : 'ctrl+shift+g',
  },
  {
    command: 'workbench.leftPanel.search.show',
    key: mac ? 'cmd+shift+f' : 'ctrl+shift+f',
  },
  {
    command: 'workbench.chatPanel.chatbox.togglePlanMode',
    key: ['shift+tab', mac ? 'cmd+.' : 'ctrl+.'],
    when: 'mainAgentChatboxFocused',
  },
  {
    command: 'workbench.chatPanel.chatbox.switchAIModel',
    key: mac ? 'cmd+/' : 'ctrl+/',
    when: 'chatPanelFocused || mainAgentChatboxFocused || agentModelSelectorFocused',
  },
  {
    command: 'workbench.terminal.new',
    key: 'ctrl+shift+`',
    when: 'terminalPanelFocused',
  },
  {
    command: 'workbench.task.new',
    key: mac ? 'cmd+n' : 'ctrl+n',
    when: 'projectWorkspaceActive',
  },
  {
    command: 'workbench.action.quickOpen',
    key: mac ? 'cmd+p' : 'ctrl+p',
    when: 'projectWorkspaceActive',
  },
  {
    command: 'workbench.feed.search',
    key: mac ? 'cmd+f' : 'ctrl+f',
    when: 'chatPanelFocused',
  },
  {
    command: 'workbench.selection.addToChat',
    key: mac ? 'cmd+u' : 'ctrl+u',
    when: 'hasTextSelection',
  },
  {
    command: 'workbench.editor.goBack',
    key: 'ctrl+-',
    when: 'projectWorkspaceActive',
  },
  {
    command: 'workbench.editor.goForward',
    key: 'ctrl+shift+-',
    when: 'projectWorkspaceActive',
  },
  {
    command: 'workbench.git.commit',
    key: mac ? 'cmd+enter' : 'ctrl+enter',
    when: 'gitCommitFocused',
  },
];
