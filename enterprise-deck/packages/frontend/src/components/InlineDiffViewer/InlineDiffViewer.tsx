import { DiffEditor, loader } from '@monaco-editor/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../monaco-worker';
import { Trans } from '@lingui/react/macro';
import { ThemeStore } from '../../models/theme';

// Configure Monaco to use the local bundled version instead of CDN
loader.config({ monaco });

// Debounce delay for Monaco model updates during streaming (ms)
const CONTENT_DEBOUNCE_MS = 150;

interface InlineDiffViewerProps {
  original: string;
  modified: string;
  filename?: string;
  height?: number | string;
  minHeight?: number;
  maxHeight?: number;
  viewMode?: 'side-by-side' | 'inline';
  wordWrap?: boolean;
  darkMode?: boolean;
  className?: string;
  onHeightChange?: (height: number) => void;
}

export const InlineDiffViewer: React.FC<InlineDiffViewerProps> = observer(
  ({
    original,
    modified,
    height = 240,
    minHeight = 120,
    maxHeight = 400,
    viewMode = 'inline',
    wordWrap = false,
    className = '',
    onHeightChange,
  }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [effectiveHeight, setEffectiveHeight] = useState<number>(
      typeof height === 'number' ? height : 240,
    );

    // Debounced content to prevent rapid Monaco model.setValue() calls during streaming
    const [debouncedOriginal, setDebouncedOriginal] = useState(original);
    const [debouncedModified, setDebouncedModified] = useState(modified);
    const isFirstRender = useRef(true);

    useEffect(() => {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        return;
      }
      const timer = setTimeout(() => {
        setDebouncedOriginal(original);
        setDebouncedModified(modified);
      }, CONTENT_DEBOUNCE_MS);
      return () => clearTimeout(timer);
    }, [original, modified]);

    const containerRef = useRef<HTMLDivElement>(null);
    const themeStore = useService(ThemeStore);
    const themeName = themeStore.useStore(() => themeStore.currentThemeName());

    // Calculate height based on content and expansion state
    const calculateHeight = useCallback(() => {
      if (isExpanded) {
        return maxHeight;
      }
      const lineCount = Math.max(
        debouncedOriginal.split('\n').length,
        debouncedModified.split('\n').length,
      );
      const calculatedHeight = Math.min(Math.max(lineCount * 18 + 40, minHeight), maxHeight);
      return typeof height === 'number' ? Math.min(height, calculatedHeight) : calculatedHeight;
    }, [debouncedOriginal, debouncedModified, height, minHeight, maxHeight, isExpanded]);

    useEffect(() => {
      const newHeight = calculateHeight();
      setEffectiveHeight(newHeight);
      onHeightChange?.(newHeight);
    }, [calculateHeight, onHeightChange]);

    const monacoOptions = useMemo<monaco.editor.IDiffEditorConstructionOptions>(
      () => ({
        renderSideBySide: viewMode === 'side-by-side',
        diffWordWrap: wordWrap ? ('on' as const) : ('off' as const),
        useInlineViewWhenSpaceIsLimited: viewMode === 'side-by-side' ? false : true,
        renderSideBySideInlineBreakpoint: viewMode === 'side-by-side' ? 0 : undefined,
        ignoreTrimWhitespace: false,
        renderIndicators: true,
        originalEditable: false,
        readOnly: true,
        domReadOnly: true,
        renderWhitespace: 'none' as const,
        minimap: { enabled: false },
        scrollbar: {
          vertical: 'auto' as const,
          horizontal: 'auto' as const,
          alwaysConsumeMouseWheel: false,
        },
        fontSize: 12,
        lineNumbers: 'on' as const,
        glyphMargin: false,
        // Disable automaticLayout: height is explicitly managed, no ResizeObserver needed
        automaticLayout: false,
        folding: false,
        lineDecorationsWidth: 6,
        lineNumbersMinChars: 3,
        renderLineHighlight: 'none' as const,
        scrollBeyondLastLine: false,
        wordWrap: wordWrap ? ('on' as const) : ('off' as const),
        // Use legacy diff algorithm: much faster than 'advanced' for streaming content
        diffAlgorithm: 'legacy' as const,
        hideUnchangedRegions: {
          enabled: true,
          revealLineCount: 3,
          minimumLineCount: 3,
          contextLineCount: 3,
        },
        // Disable expensive decorations
        occurrencesHighlight: 'off' as const,
        selectionHighlight: false,
        bracketPairColorization: { enabled: false },
        hover: { enabled: false },
        colorDecorators: false,
        links: false,
        codeLens: false,
        inlayHints: { enabled: 'off' as const },
        guides: { indentation: false },
      }),
      [viewMode, wordWrap],
    );

    const showExpansionButton = useMemo(() => {
      const lineCount = Math.max(
        debouncedOriginal.split('\n').length,
        debouncedModified.split('\n').length,
      );
      return lineCount * 18 > effectiveHeight || effectiveHeight < maxHeight;
    }, [debouncedOriginal, debouncedModified, effectiveHeight, maxHeight]);

    return (
      <div
        ref={containerRef}
        className={`inline-diff-viewer-container relative rounded-lg overflow-hidden border border-default-200 ${className}`}
      >
        <div className='diff-editor-wrapper' style={{ height: `${effectiveHeight}px` }}>
          <DiffEditor
            theme={themeName}
            original={debouncedOriginal}
            modified={debouncedModified}
            options={monacoOptions}
            loading={
              <div className='flex items-center justify-center h-full text-xs text-default-500'>
                <Trans>Loading diff…</Trans>
              </div>
            }
          />
        </div>
        {showExpansionButton && (
          <div className='flex justify-center items-center z-10'>
            <button
              className='h-5 w-full px-2 text-[10px] bg-transparent flex items-center justify-center gap-1'
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <ChevronUp className='w-3 h-3' /> : <ChevronDown className='w-3 h-3' />}
              {isExpanded ? <Trans>Collapse</Trans> : <Trans>Expand</Trans>}
            </button>
          </div>
        )}
      </div>
    );
  },
);

InlineDiffViewer.displayName = 'InlineDiffViewer';
