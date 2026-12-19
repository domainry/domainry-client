import { Menu } from '@tauri-apps/api/menu';

type Options = {
  menuType: 'file' | 'directory' | 'empty';
  isRoot: boolean;
  hasClipboard: boolean;
  allowRevealInFileManager: boolean;
};

export function explorerActions({ menuType, isRoot, hasClipboard, allowRevealInFileManager }: Options) {
  const actions: [string, string][] = [];
  if (menuType !== 'file') actions.push(['create-file', '新建文件…'], ['create-directory', '新建文件夹…']);
  if (menuType !== 'empty') actions.push(['add-to-deck', '添加到对话']);
  if (allowRevealInFileManager)
    actions.push([
      'reveal-in-finder',
      globalThis.navigator?.platform?.includes('Mac') ? '在 Finder 中显示' : '在文件管理器中显示',
    ]);
  if (!isRoot && menuType !== 'empty') {
    actions.push(
      ['cut', '剪切'],
      ['copy', '复制'],
      ['copy-path', '复制路径'],
      ['copy-relative-path', '复制相对路径'],
    );
    actions.push(['rename', '重命名'], ['delete', '删除…']);
  }
  if (hasClipboard && menuType !== 'file') actions.push(['paste', '粘贴']);
  return actions;
}

// Native popup() doesn't report dismissal on every platform. Release the
// outstanding request on the next interaction, even when no item was chosen.
let dismiss: (() => void) | undefined;
export async function showExplorerMenu(options: Options) {
  dismiss?.();
  const listeners = new AbortController();
  let finish!: (value: string | null) => void;
  const result = new Promise<string | null>((resolve) => {
    finish = resolve;
  });
  const cancel = () => finish(null);
  dismiss = cancel;
  let menu: Menu | undefined;
  try {
    menu = await Menu.new({
      items: explorerActions(options).map(([value, text]) => ({ text, action: () => finish(value) })),
    });
    if (dismiss !== cancel) return null;
    for (const event of ['pointerdown', 'keydown', 'pagehide']) {
      window.addEventListener(event, cancel, { capture: true, signal: listeners.signal });
    }
    await menu.popup();
    return await result;
  } finally {
    if (dismiss === cancel) dismiss = undefined;
    listeners.abort();
    await menu?.close();
  }
}
