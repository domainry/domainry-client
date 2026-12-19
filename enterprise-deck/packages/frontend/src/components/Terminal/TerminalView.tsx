import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import {
  type MouseEvent,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { appController } from '../../models/AppController';
import { normalizeTerminalSettings } from '../SettingsPage/SettingsDefaults';
import type { TerminalModel } from '../../models/TerminalModel';
import { ipcService } from '../../services/IPCService';
import { menuService } from '../../services/MenuService';
import { isWindows } from '../../utils/platform';
import { useMemoizedFn } from '../../utils/useMemoizedFn';
import { AddToChatButton } from '../AddToChat/AddToChatButton';
import './terminal.less';
import { useXtermTheme } from './xtermTheme';

interface TerminalViewProps {
  terminal: TerminalModel;
  className?: string;
  onXtermReady?: (xterm: Terminal) => void;
  onSearchClose?: () => void;
  onAddToChat?: (payload: { selectedText: string; startLine?: number; endLine?: number }) => void;
  isSearchActive?: boolean;
}

export interface TerminalViewHandle {
  triggerResize: () => void;
  getXterm: () => Terminal | null;
}

export const TerminalView = observer(
  forwardRef<TerminalViewHandle, TerminalViewProps>((props, ref) => {
    useLingui();
    const { terminal, className, onXtermReady, onSearchClose, onAddToChat, isSearchActive } =
      props;
    const containerRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<Terminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const selectionOverlayRafRef = useRef<number | null>(null);
    const onSearchCloseRef = useRef(onSearchClose);
    onSearchCloseRef.current = onSearchClose;
    const onAddToChatRef = useRef(onAddToChat);
    onAddToChatRef.current = onAddToChat;
    const isSearchActiveRef = useRef(isSearchActive);
    isSearchActiveRef.current = isSearchActive;

    const terminalSettings = normalizeTerminalSettings(appController.settings?.terminal);
    const xtermTheme = useXtermTheme(xtermRef);
    const [selectionOverlay, setSelectionOverlay] = useState<{
      left: number;
      top: number;
      pinBottom: boolean;
      selectedText: string;
      startLine?: number;
      endLine?: number;
    } | null>(null);

    const fit = useMemoizedFn(() => {
      if (!fitAddonRef.current) return;
      requestAnimationFrame(() => {
        fitAddonRef.current?.fit();
      });
    });

    // Debounced fit function using lodash
    // biome-ignore lint/suspicious/noFocusedTests: fit() is xterm FitAddon, not a test helper
    const debouncedFit = useMemo(() => debounce(() => fit(), 300), [fit]);

    // Expose methods to parent component
    useImperativeHandle(ref, () => ({
      triggerResize: () => {
        // biome-ignore lint/suspicious/noFocusedTests: fit() is xterm FitAddon, not a test helper
        fit();
      },
      getXterm: () => xtermRef.current,
    }));

    // biome-ignore lint/correctness/useExhaustiveDependencies: terminal init effect intentionally runs once per terminal instance; re-running on setting changes would recreate the xterm
    useEffect(() => {
      if (!containerRef.current) return;
      const additionalFontFamily = terminalSettings.fontFamily
        ? `${terminalSettings.fontFamily}, `
        : '';
      const xterm = new Terminal({
        cursorBlink: terminalSettings.cursorBlink,
        cursorStyle: terminalSettings.cursorStyle,
        fontFamily: `${additionalFontFamily}JetBrains Mono, monospace, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`,
        fontSize: terminalSettings.fontSize,
        theme: xtermTheme,
        lineHeight: terminalSettings.lineHeight,
        letterSpacing: terminalSettings.letterSpacing,
        scrollback: 2000,
        allowProposedApi: true,
      });
      xterm.attachCustomKeyEventHandler(event => {
        if (event.ctrlKey && event.key === 'Tab') {
          return false;
        }
        const addToChatModifier = isWindows() ? event.ctrlKey : event.metaKey;
        if (addToChatModifier && event.key.toLowerCase() === 'l' && event.type === 'keydown') {
          const payload = getSelectionPayload();
          if (payload && onAddToChatRef.current) {
            event.preventDefault();
            event.stopPropagation();
            onAddToChatRef.current(payload);
            clearTerminalSelection();
            return false;
          }
        }
        const clearModifier = isWindows() ? event.ctrlKey : event.metaKey;
        if (
          clearModifier &&
          event.key.toLowerCase() === 'k' &&
          event.type === 'keydown'
        ) {
          event.preventDefault();
          xterm.clear();
          return false;
        }
        if (event.key === 'Escape' && event.type === 'keydown' && onSearchCloseRef.current) {
          event.preventDefault();
          onSearchCloseRef.current();
          return false;
        }
        if (isWindows()) {
          if (event.ctrlKey && event.key === 'v') {
            return false;
          }
          if (event.ctrlKey && event.key === 'x' && xterm.hasSelection()) {
            return false;
          }
          if (event.ctrlKey && event.key === 'c' && xterm.hasSelection()) {
            return false;
          }
        }
        return true;
      });
      const fitAddon = new FitAddon();

      setupTerminal(xterm, fitAddon);

      xtermRef.current = xterm;
      fitAddonRef.current = fitAddon;
      xterm.open(containerRef.current);
      onXtermReady?.(xterm);
      // 延后一帧再执行 fit，避免 open 初始化阶段 renderer 尚未准备好导致异常
      const rafId = requestAnimationFrame(() => {
        fitAddon.fit();
      });
      // 再补充一次异步 fit，覆盖极端时序
      const toId = setTimeout(() => {
        if (fitAddonRef.current) {
          fitAddonRef.current.fit();
        }
      }, 0);
      connectToModel(xterm, terminal);

      return () => {
        cleanupTerminal(xterm, fitAddon, terminal);
        cancelAnimationFrame(rafId);
        clearTimeout(toId);
      };
    }, [terminal]);

    // Add ResizeObserver to handle container size changes
    // biome-ignore lint/correctness/useExhaustiveDependencies: re-attach ResizeObserver whenever a new terminal (and thus fitAddon) is mounted
    useEffect(() => {
      if (!containerRef.current || !fitAddonRef.current) return;

      const resizeObserver = new ResizeObserver(() => {
        debouncedFit();
      });

      resizeObserver.observe(containerRef.current);

      return () => {
        resizeObserver.disconnect();
        debouncedFit.cancel();
      };
    }, [terminal, debouncedFit]);

    const setupTerminal = (xterm: Terminal, fitAddon: FitAddon) => {
      xterm.loadAddon(fitAddon);
      xterm.loadAddon(
        new WebLinksAddon((_event, uri) => {
          ipcService.file.openExternal(uri);
        }),
      );
    };

    const connectToModel = async (xterm: Terminal, terminalModel: TerminalModel) => {
      // Data from terminal to xterm

      // Attach sink for history recovery
      terminalModel.attachSink(
        (data: Uint8Array | string, options?: { cols?: number; rows?: number }) => {
          // Guard: component may have unmounted
          if (!xtermRef.current) return;
          if (options?.cols && options?.rows) {
            if (xterm.cols !== options.cols || xterm.rows !== options.rows) {
              xterm.resize(options.cols, options.rows);
            }
            xterm.write(data);
            fitAddonRef.current?.fit();
          } else {
            xterm.write(data);
          }
        },
      );

      xterm.onData(data => {
        terminalModel.write(data);
      });

      // Handle resize
      xterm.onResize(({ cols, rows }) => {
        if (!terminalModel.connected) return;
        terminalModel.resize(cols, rows);
      });
      try {
        await terminalModel.init(xterm.rows, xterm.cols);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        xterm.write(`\r\n${message}\r\n`);
        return;
      }
      // After connected, sync actual terminal size since fitAddon.fit() may
      // have resized xterm while PTY was being created with stale dimensions
      const syncSize = () => {
        // Guard: component may have unmounted and disposed the terminal
        if (!xtermRef.current) return;
        fitAddonRef.current?.fit();
        terminalModel.resize(xterm.cols, xterm.rows);
      };
      if (terminalModel.connected) {
        syncSize();
      } else {
        terminalModel.events.once('connected', syncSize);
      }
      xterm.focus();
    };

    const cleanupTerminal = (xterm: Terminal, fitAddon: FitAddon, terminalModel: TerminalModel) => {
      terminalModel.detachSink();
      terminalModel.disconnect();
      // Clear refs before dispose so any in-flight async callbacks (e.g. connectToModel
      // awaiting terminalModel.init) see null and skip fit() calls on a disposed terminal.
      xtermRef.current = null;
      fitAddonRef.current = null;
      xterm.dispose();
      fitAddon.dispose();
    };

    const getSelectionPayload = useMemoizedFn(() => {
      const xterm = xtermRef.current;
      if (!xterm) return null;
      const selectedText = xterm.getSelection();
      if (!xterm.hasSelection() || !selectedText?.trim()) return null;
      const selectionPosition = xterm.getSelectionPosition();
      const startLine =
        selectionPosition !== undefined
          ? Math.min(selectionPosition.start.y, selectionPosition.end.y) + 1
          : undefined;
      const endLine =
        selectionPosition !== undefined
          ? Math.max(selectionPosition.start.y, selectionPosition.end.y) + 1
          : undefined;
      return { selectedText, startLine, endLine };
    });

    const clearTerminalSelection = useMemoizedFn(() => {
      const xterm = xtermRef.current;
      if (!xterm) return;
      xterm.clearSelection();
      setSelectionOverlay(null);
    });

    const selectCommandBlockByClick = useMemoizedFn((clientY: number) => {
      const xterm = xtermRef.current;
      const container = containerRef.current;
      if (!xterm || !container) return;
      if (xterm.buffer.active.type === 'alternate') return;
      if (xterm.hasSelection()) return;
      const rect = container.getBoundingClientRect();
      const offsetY = clientY - rect.top;
      if (offsetY < 0 || offsetY > rect.height || rect.height <= 0 || xterm.rows <= 0) return;
      const rowHeight = rect.height / xterm.rows;
      const rowInViewport = Math.floor(offsetY / rowHeight);
      if (rowInViewport < 0 || rowInViewport >= xterm.rows) return;
      const absoluteRow = xterm.buffer.active.viewportY + rowInViewport;

      const getLineText = (row: number) =>
        xterm.buffer.active.getLine(row)?.translateToString(true) ?? '';
      const isPromptLine = (text: string) => {
        const trimmed = text.trim();
        if (!trimmed) return false;
        const firstToken = trimmed.split(/\s+/)[0];
        return /[➜❯$#%>]/.test(firstToken);
      };
      const hasCommandInput = (text: string) => {
        const trimmed = text.trim();
        if (!isPromptLine(trimmed)) return false;
        const tokens = trimmed.split(/\s+/).filter(Boolean);
        if (tokens.length < 2) return false;
        const promptTailTokens = new Set(['$', '#', '%', '>', '❯', '➜', '✗', '✘', '›', '»']);
        const isPromptToken = (token: string) => {
          if (promptTailTokens.has(token)) return true;
          return /[$#%>]$/.test(token);
        };
        let markerIndex = -1;
        for (let i = 0; i < tokens.length; i++) {
          if (isPromptToken(tokens[i])) {
            markerIndex = i;
          }
        }
        if (markerIndex <= 0) return false;
        return markerIndex < tokens.length - 1;
      };
      const clickedText = getLineText(absoluteRow);
      if (isPromptLine(clickedText) && !hasCommandInput(clickedText)) return;
      if (!clickedText.trim()) return;

      let promptRow = -1;
      const scanUpStart = Math.max(0, absoluteRow - 300);
      for (let row = absoluteRow; row >= scanUpStart; row--) {
        const text = getLineText(row);
        if (isPromptLine(text)) {
          promptRow = row;
          break;
        }
      }
      if (promptRow < 0) return;

      const promptText = getLineText(promptRow);
      if (!hasCommandInput(promptText)) return;

      let nextPromptRow = -1;
      const scanDownEnd = Math.min(xterm.buffer.active.length - 1, promptRow + 500);
      for (let row = promptRow + 1; row <= scanDownEnd; row++) {
        const text = getLineText(row);
        if (isPromptLine(text)) {
          nextPromptRow = row;
          break;
        }
      }

      const blockEnd = nextPromptRow > 0 ? nextPromptRow - 1 : scanDownEnd;
      if (blockEnd < promptRow) return;

      const hasNonEmptyContent = (() => {
        for (let row = promptRow; row <= blockEnd; row++) {
          if (getLineText(row).trim()) return true;
        }
        return false;
      })();
      if (!hasNonEmptyContent) return;

      xterm.selectLines(promptRow, blockEnd);
      syncSelectionOverlay();
    });

    const syncSelectionOverlay = useMemoizedFn(() => {
      if (selectionOverlayRafRef.current !== null) {
        cancelAnimationFrame(selectionOverlayRafRef.current);
      }
      selectionOverlayRafRef.current = requestAnimationFrame(() => {
        if (isSearchActiveRef.current) {

          return;
        }
        const payload = getSelectionPayload();
        if (!payload) {
          setSelectionOverlay(null);
          return;
        }
        if (!containerRef.current) {
          setSelectionOverlay(null);
          return;
        }
        const selectionLayer = containerRef.current.querySelector('.xterm-selection');
        const rects = selectionLayer
          ? Array.from(selectionLayer.querySelectorAll('div')).map(item =>
              item.getBoundingClientRect(),
            )
          : [];
        if (rects.length === 0) {
          setSelectionOverlay(null);
          return;
        }
        const firstRect = rects.reduce((acc, current) => {
          if (current.top < acc.top) return current;
          if (current.top === acc.top && current.left < acc.left) return current;
          return acc;
        });
        const containerRect = containerRef.current.getBoundingClientRect();
        const calculatedTop = Math.max(0, firstRect.bottom - containerRect.top + 4);
        const overlayHeight = 28;
        const pinBottom = calculatedTop + overlayHeight > containerRect.height;
        setSelectionOverlay({
          left: Math.max(0, firstRect.left - containerRect.left),
          top: calculatedTop,
          pinBottom,
          ...payload,
        });
      });
    });

    const showOverlayFromMouseUp = useMemoizedFn((payload: { selectedText: string; startLine?: number; endLine?: number }) => {
      if (!containerRef.current) return;
      const selectionLayer = containerRef.current.querySelector('.xterm-selection');
      const rects = selectionLayer
        ? Array.from(selectionLayer.querySelectorAll('div')).map(item =>
            item.getBoundingClientRect(),
          )
        : [];
      if (rects.length === 0) {
        setSelectionOverlay(null);
        return;
      }
      const firstRect = rects.reduce((acc, current) => {
        if (current.top < acc.top) return current;
        if (current.top === acc.top && current.left < acc.left) return current;
        return acc;
      });
      const containerRect = containerRef.current.getBoundingClientRect();
      const calculatedTop = Math.max(0, firstRect.bottom - containerRect.top + 4);
      const overlayHeight = 28;
      const pinBottom = calculatedTop + overlayHeight > containerRect.height;
      setSelectionOverlay({
        left: Math.max(0, firstRect.left - containerRect.left),
        top: calculatedTop,
        pinBottom,
        ...payload,
      });
    });

    useEffect(() => {
      if (!isSearchActive) {
        setSelectionOverlay(null);
      }
    }, [isSearchActive]);

    useEffect(() => {
      const handleConnect = () => {
        if (!fitAddonRef.current || !xtermRef.current) return;
        fitAddonRef.current.fit();
        terminal.resize(xtermRef.current.cols, xtermRef.current.rows);
      };
      terminal.events.on('connected', handleConnect);
      return () => {
        terminal.events.off('connected', handleConnect);
      };
    }, [terminal]);

    const handleContextMenu = useMemoizedFn(async (event: MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      const payload = getSelectionPayload();
      const hasSelection = !!payload;
      await menuService.showMenu(
        `terminal-context-menu-${terminal.id}`,
        [
          {
            label: t`Copy`,
            command: 'copy',
            accelerator: 'CmdOrCtrl+C',
            enabled: hasSelection,
            onClick: () => {
              if (!payload) return;
              void navigator.clipboard.writeText(payload.selectedText);
            },
          },
          {
            label: t`Paste`,
            command: 'paste',
            accelerator: 'CmdOrCtrl+V',
            enabled: true,
            onClick: async () => {
              const text = await navigator.clipboard.readText();
              if (text && xtermRef.current) {
                terminal.write(text);
              }
            },
          },
          {
            label: t`Clear`,
            command: 'clear',
            accelerator: 'CmdOrCtrl+K',
            enabled: true,
            onClick: () => {
              xtermRef.current?.clear();
            },
          },
        ],
        { x: event.clientX, y: event.clientY },
      );
    });

    // biome-ignore lint/correctness/useExhaustiveDependencies: depend on `terminal` to re-subscribe after the init effect replaces xtermRef.current
    useEffect(() => {
      const xterm = xtermRef.current;
      if (!xterm) return;
      const selectionDisposable = xterm.onSelectionChange(() => {
        syncSelectionOverlay();
      });
      const scrollDisposable = xterm.onScroll(() => {
        syncSelectionOverlay();
      });
      return () => {
        if (selectionOverlayRafRef.current !== null) {
          cancelAnimationFrame(selectionOverlayRafRef.current);
          selectionOverlayRafRef.current = null;
        }
        selectionDisposable.dispose();
        scrollDisposable.dispose();
      };
    }, [terminal, syncSelectionOverlay]);

    useEffect(() => {
      const handleDocumentMouseDown = (event: globalThis.MouseEvent) => {
        const container = containerRef.current;
        if (!container) return;
        const targetNode = event.target as Node | null;
        if (!targetNode) return;
        if (
          targetNode instanceof Element &&
          targetNode.closest('[data-terminal-add-to-chat-overlay]')
        ) {
          return;
        }
        // Clicks inside the terminal search bar should NOT clear xterm's
        // selection. SearchAddon.findNext relies on the current selection to
        // advance to the next match; without this guard, clicking the Next /
        // Previous buttons would wipe the selection and the search would
        // repeatedly return the first match.
        if (
          targetNode instanceof Element &&
          targetNode.closest('[data-terminal-search-bar]')
        ) {
          return;
        }
        if (container.contains(targetNode)) return;
        clearTerminalSelection();
      };
      document.addEventListener('mousedown', handleDocumentMouseDown, true);
      return () => {
        document.removeEventListener('mousedown', handleDocumentMouseDown, true);
      };
    }, [clearTerminalSelection]);

    return (
      <div className='w-full h-full relative' onContextMenu={handleContextMenu}>
        {selectionOverlay && (
          <div
            data-terminal-add-to-chat-overlay
            className='absolute z-20'
            style={{
              left: selectionOverlay.left,
              top: selectionOverlay.pinBottom ? undefined : selectionOverlay.top,
              bottom: selectionOverlay.pinBottom ? 0 : undefined,
            }}
          >
            <AddToChatButton
              onClick={() => {
                if (!onAddToChat) return;
                onAddToChat({
                  selectedText: selectionOverlay.selectedText,
                  startLine: selectionOverlay.startLine,
                  endLine: selectionOverlay.endLine,
                });
                clearTerminalSelection();
              }}
              theme={document.documentElement.classList.contains('light') ? 'light' : 'dark'}
            />
          </div>
        )}
        <div
          ref={containerRef}
          onMouseUp={event => {
            if (event.button !== 0) return;
            if (isSearchActiveRef.current) {
              const payload = getSelectionPayload();
              if (payload) {
                showOverlayFromMouseUp(payload);
              }
              return;
            }
            selectCommandBlockByClick(event.clientY);
            syncSelectionOverlay();
          }}
          onMouseDown={event => {
            if (event.button !== 0) return;
          }}
          className={`terminal-container w-full h-full ${className || ''}`}
        />
      </div>
    );
  }),
);
