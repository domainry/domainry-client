/**
 * AddToChatButton - "Add to Chat" 按钮组件
 *
 * 该组件会通过 React Portal 渲染到 Monaco Widget 的 DOM 节点中
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import React from 'react';
import { formatShortcut } from '../../utils/formatShortcut';
import { isMac } from '../../utils/platform';

export interface AddToChatButtonProps {
  onClick: () => void;
  theme?: 'light' | 'dark';
}

const getShortcutText = (): string => {
  return formatShortcut(isMac() ? 'cmd+l' : 'ctrl+l');
};

export const AddToChatButton: React.FC<AddToChatButtonProps> = ({ onClick, theme = 'dark' }) => {
  useLingui();
  const shortcutText = getShortcutText();

  const isLight = theme === 'light';

  const buttonClass = isLight
    ? 'flex items-center gap-2 px-[0.375rem] py-[0.2rem] bg-white/75 backdrop-blur-sm text-gray-900/90 text-xs font-medium rounded-md border border-gray-900/10 hover:bg-white/85 hover:border-gray-900/20 transition-all cursor-pointer outline-none whitespace-nowrap'
    : 'flex items-center gap-2 px-[0.375rem] py-[0.2rem] bg-black/75 backdrop-blur-sm text-white/90 text-xs font-medium rounded-md border border-white/10 hover:bg-black/85 hover:border-white/20 transition-all cursor-pointer outline-none whitespace-nowrap';

  const shortcutClass = isLight ? 'text-gray-900/50 text-[11px]' : 'text-white/50 text-[11px]';

  const boxShadow = isLight
    ? '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1)'
    : '0 4px 12px rgba(0, 0, 0, 0.5), 0 2px 4px rgba(0, 0, 0, 0.3)';

  return (
    <button className={buttonClass} style={{ boxShadow }} onClick={onClick} type='button'>
      <span>{t`Add to Chat`}</span>
      <span className={shortcutClass}>{shortcutText}</span>
    </button>
  );
};
