import { Editor } from '@monaco-editor/react';
import { cn, Textarea } from '@verdent/design/v2';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';

import { ThemeStore } from '../../models/theme';
import { themeMatchToKey } from '../../themes/editorThemes';
import { useTheme } from '../ThemeContext';
import { useMonacoThemeReady } from './useMonacoThemeReady';

interface SettingsRulesEditorProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  height?: string;
  emptyContent?: ReactNode;
  className?: string;
  variant?: 'editor' | 'plain-text';
}

export const SettingsRulesEditor = observer(
  ({
    value,
    onChange,
    onBlur,
    height = '300px',
    emptyContent,
    className,
    variant = 'editor',
  }: SettingsRulesEditorProps) => {
    const themeStore = useService(ThemeStore);
    const { theme } = useTheme();
    const selectedFamily = themeStore.useStore(state => state.selectedFamily);
    const themeName =
      themeMatchToKey[selectedFamily as keyof typeof themeMatchToKey]?.[theme] ??
      (theme === 'dark' ? 'pierre-dark' : 'pierre-light');
    const isMonacoThemeReady = useMonacoThemeReady();

    if (variant === 'plain-text') {
      return (
        <div className={cn('relative min-h-0', className)} style={{ height }}>
          {!value && emptyContent && (
            <div className='pointer-events-none absolute inset-x-3 top-2 z-10 whitespace-pre-wrap text-sm leading-[22px] text-black-clear-25-v2'>
              {emptyContent}
            </div>
          )}
          <Textarea
            value={value}
            onValueChange={onChange}
            onBlur={onBlur}
            disableAutosize
            classNames={{
              base: 'h-full min-h-0',
              inputWrapper: '!h-full !min-h-0 !rounded-[12px] !px-3 !py-2',
              innerWrapper: 'h-full',
              input: '!h-full',
            }}
          />
        </div>
      );
    }

    return (
      <div
        className={cn(
          'relative overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2',
          className,
        )}
      >
        {!value && emptyContent && (
          <div className='pointer-events-none absolute left-[66px] top-3 z-10 whitespace-pre-wrap text-[13px] leading-[19px] text-black-clear-45-v2'>
            {emptyContent}
          </div>
        )}
        {isMonacoThemeReady ? (
          <Editor
            height={height}
            defaultLanguage='markdown'
            value={value}
            onChange={nextValue => onChange(nextValue || '')}
            onMount={editor => {
              editor.onDidBlurEditorText(() => onBlur?.());
            }}
            theme={themeName}
            options={{
              // Markdown rules do not need symbol lookups while switching settings tabs.
              occurrencesHighlight: 'off',
              minimap: { enabled: false },
              lineNumbers: 'on',
              lineNumbersMinChars: 4,
              lineDecorationsWidth: 0,
              wordWrap: 'on',
              scrollBeyondLastLine: false,
              fontSize: 13,
              tabSize: 2,
              automaticLayout: true,
              padding: { top: 12, bottom: 12 },
              scrollbar: {
                verticalScrollbarSize: 8,
                horizontalScrollbarSize: 8,
                alwaysConsumeMouseWheel: false,
              },
            }}
          />
        ) : (
          <div style={{ height }} />
        )}
      </div>
    );
  },
);
