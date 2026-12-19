import { Trans } from '@lingui/react/macro';
import { ArrowDownAIcon } from '@verdent/design/icons';
import { useService } from '@verdent/service-store-sdk';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import { reaction } from 'mobx';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

import { ThemeStore } from '../../models/theme';
import { getShikiHighlighter } from '../../services/theme/ShikiHighlighter';
import { CopyButton } from '../CopyButton';

const MAX_HEIGHT = 300;

type Props = {
  code: string;
  language: string;
  className?: string;
  wrap?: boolean;
  toolbar?: boolean;
  displayLabel?: string;
  onLabelClick?: () => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
};

export function CodeBlock({
  code,
  language,
  className,
  wrap,
  toolbar,
  displayLabel,
  onLabelClick,
  initialExpanded = false,
  onExpandedChange,
}: Props) {
  const themeStore = useService(ThemeStore);
  const [themeName, setThemeName] = useState(() => themeStore.currentThemeName());
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  const [needsExpand, setNeedsExpand] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const lang = String(language).toLowerCase();

  useEffect(() => {
    const dispose = reaction(
      () => themeStore.currentThemeName(),
      newTheme => setThemeName(newTheme),
    );
    return dispose;
  }, [themeStore]);

  // Sync themeStore.systemTheme with <html> class changes (dark/light)
  // This ensures CodeBlock re-renders on theme switch even in windows
  // where MonacoThemeInitializer is not mounted (e.g., Manager window)
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const isDark = root.classList.contains('dark');
      themeStore.getState().updateSystemTheme(isDark);
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [themeStore]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: code and themeName changes affect scrollHeight measurement
  useEffect(() => {
    if (contentRef.current) {
      setNeedsExpand(contentRef.current.scrollHeight > MAX_HEIGHT);
    }
  }, [code, themeName]);

  const highlighter = getShikiHighlighter();

  const codeElement = useMemo(() => {
    if (highlighter) {
      try {
        const loadedLangs = highlighter.getLoadedLanguages();
        const langToUse = loadedLangs.includes(lang) ? lang : 'plaintext';
        const hast = highlighter.codeToHast(code, {
          lang: langToUse,
          theme: themeName,
        });
        const preNode = hast.children[0];
        if (preNode && preNode.type === 'element') {
          const originalStyle = (preNode.properties?.style as string) || '';
          preNode.properties = {
            ...preNode.properties,
            className: [
              toolbar ? '!bg-transparent' : '!bg-background-feed-AI-background-v2',
              `language-${lang}`,
              className,
            ].filter(Boolean) as string[],
            style: `${originalStyle}; white-space: ${wrap ? 'pre-wrap' : 'pre'};`,
          };
        }
        return toJsxRuntime(hast, { Fragment, jsx, jsxs });
      } catch {
        return null;
      }
    }
    return null;
  }, [code, lang, themeName, wrap, className, highlighter, toolbar]);

  const fallbackElement = !codeElement ? (
    <pre
      className={`${toolbar ? '!bg-transparent' : '!bg-background-feed-AI-background-v2'} language-${lang} ${className || ''}`}
      style={{
        whiteSpace: wrap ? 'pre-wrap' : 'pre',
      }}
    >
      <code className={`language-${lang}`}>{code}</code>
    </pre>
  ) : null;

  const renderedCode = codeElement || fallbackElement;

  const toggleExpanded = () => {
    const next = !isExpanded;
    setIsExpanded(next);
    onExpandedChange?.(next);
  };

  const expandButton = needsExpand && (
    <div
      className='absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center justify-center gap-1 px-[4px] py-[2px] text-[12px] cursor-pointer text-black-clear-65-v2 hover:text-black-clear-85-v2 text-xs select-none !bg-background-deck-module-background-v2 rounded-t-[6px]'
      onClick={toggleExpanded}
    >
      <span>{isExpanded ? <Trans>Fold</Trans> : <Trans>Expand all</Trans>}</span>
      <ArrowDownAIcon
        size={14}
        className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
      />
    </div>
  );

  if (toolbar) {
    return (
      <div className='markdown-code-block relative mb-4 mt-2 overflow-hidden rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'>
        <div className='z-10 flex min-h-11 select-none items-center justify-between px-3 py-2'>
          <span
            className={`text-[14px] font-normal leading-5 text-black-clear-85-v2 ${onLabelClick ? 'cursor-pointer hover:underline' : ''}`}
            onClick={onLabelClick}
          >
            {displayLabel || language}
          </span>
          <span className='flex flex-1 items-center justify-end gap-1'>
            {code && (
              <CopyButton
                text={code}
                size={24}
                className='!text-black-clear-45-v2 [&_svg]:!size-[14px]'
              />
            )}
          </span>
        </div>
        <div
          ref={contentRef}
          className='overflow-y-auto'
          style={{ maxHeight: isExpanded ? undefined : MAX_HEIGHT }}
        >
          {renderedCode}
        </div>
        {expandButton}
      </div>
    );
  }

  return (
    <div className='relative'>
      <div
        ref={contentRef}
        className='overflow-y-auto border border-clear-50'
        style={{ maxHeight: isExpanded ? undefined : MAX_HEIGHT }}
      >
        {renderedCode}
      </div>
      {expandButton}
    </div>
  );
}
