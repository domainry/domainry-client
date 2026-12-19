import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  ClosureIcon,
  IncreaseIcon,
  SearchIcon,
  TerminalIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { useMemoizedFn } from 'ahooks';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { appController } from '../../models/AppController';
import type { TerminalGroupModel } from '../../models/TerminalGroupModel';
import type { TerminalModel } from '../../models/TerminalModel';
import { HorizontalScroll } from '../HorizontalScroll';
import { logTerminalClick, logTerminalDisplay } from './logTerminal';
import { TerminalContainer, type TerminalContainerHandle } from './TerminalContainer';

interface TerminalGroupProps {
  model: TerminalGroupModel;
  className?: string;
  onClose?: () => void;
}

export interface TerminalGroupHandle {
  triggerResize: () => void;
}

export const TerminalGroup = observer(
  forwardRef<TerminalGroupHandle, TerminalGroupProps>((props, ref) => {
    useLingui();
    const { model, className, onClose } = props;
    const terminals: TerminalModel[] = model.terminals;
    const activeTerminal = model.activeTerminal;
    const containerRef = useRef<TerminalContainerHandle>(null);
    const tabScrollRef = useRef<HTMLDivElement | null>(null);
    const hasLoggedDisplayRef = useRef(false);
    const shortcutFocusedRef = useRef(false);

    const handleClose = useMemoizedFn(() => {
      logTerminalClick('hide_panel');
      onClose?.();
    });

    const handleSearch = useMemoizedFn(() => {
      logTerminalClick('terminal_search');
      containerRef.current?.showSearch();
    });

    useImperativeHandle(ref, () => ({
      triggerResize: () => {
        containerRef.current?.triggerResize();
      },
    }));

    useEffect(() => {
      const dispose = appController.shortcut.listenCommand('workbench.terminal.new', () => {
        if (shortcutFocusedRef.current) {
          model.createAndActiveTerminal();
        }
      });
      return () => {
        dispose();
        shortcutFocusedRef.current = false;
        appController.shortcut.removeContext('terminalPanelFocused');
      };
    }, [model]);

    useEffect(() => {
      if (terminals.length > 0 && activeTerminal && !hasLoggedDisplayRef.current) {
        hasLoggedDisplayRef.current = true;
        logTerminalDisplay();
      }
    }, [terminals.length, activeTerminal]);

    useEffect(() => {
      const container = tabScrollRef.current;
      if (!container || !model.activeTerminalId) return;
      const activeTab = container.querySelector<HTMLElement>(
        `[data-terminal-tab-id="${model.activeTerminalId}"]`,
      );
      if (!activeTab) return;
      const { left: containerLeft, right: containerRight } = container.getBoundingClientRect();
      const { left: tabLeft, right: tabRight } = activeTab.getBoundingClientRect();
      if (tabLeft < containerLeft || tabRight > containerRight) {
        activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    }, [model.activeTerminalId, terminals.length]);

    if (terminals.length === 0 || !activeTerminal) return null;

    return (
      <div
        onFocus={() => {
          shortcutFocusedRef.current = true;
          appController.shortcut.addContext('terminalPanelFocused');
        }}
        onBlur={event => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ) {
            return;
          }
          shortcutFocusedRef.current = false;
          appController.shortcut.removeContext('terminalPanelFocused');
        }}
        tabIndex={-1}
        className={`w-full h-full !outline-none ${className || ''}`}
      >
        <div className='w-full h-full flex flex-col select-none overflow-hidden'>
          <div className='terminal-header flex h-10 flex-none items-center justify-between gap-1 px-2 select-none'>
            <div className='flex min-w-0 flex-1 items-center gap-1 overflow-hidden'>
              <HorizontalScroll
                ref={tabScrollRef}
                className='min-w-0 flex items-center !overflow-y-visible'
                verticalToHorizontalFactor={1.2}
              >
                <div className='flex h-8 min-w-fit items-center gap-1 whitespace-nowrap'>
                  {terminals.map((terminal, index) => {
                    const active = terminal.id === model.activeTerminalId;
                    return (
                      <div
                        key={terminal.id}
                        data-terminal-tab-id={terminal.id}
                        className={clsx(
                          'group relative flex h-8 flex-none items-center justify-center gap-1 rounded-[8px] px-2 text-[14px] font-normal leading-[22px] transition-colors',
                          active
                            ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
                            : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2',
                        )}
                        onClick={() => model.setActiveById(terminal.id)}
                      >
                        <span className='flex size-4 shrink-0 items-center justify-center group-hover:hidden'>
                          <TerminalIcon size={16} />
                        </span>
                        <span
                          className='hidden size-4 shrink-0 items-center justify-center rounded-[4px] text-black-clear-45-v2 transition-colors hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2 group-hover:flex'
                          onClick={event => {
                            event.stopPropagation();
                            logTerminalClick('kill_terminal');
                            if (terminals.length === 1) {
                              onClose?.();
                            }
                            model.killTerminal(terminal.id);
                          }}
                        >
                          <ClosureIcon size={12} />
                        </span>
                        <span className='max-w-[160px] truncate text-[14px] font-normal leading-[22px] text-current'>
                          {model.getDisplayName(terminal, index)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </HorizontalScroll>
              <button
                type='button'
                aria-label={appController.shortcut.formatWithTips('workbench.terminal.new')}
                title={appController.shortcut.formatWithTips('workbench.terminal.new')}
                className='flex size-8 shrink-0 items-center justify-center rounded-[8px] text-black-clear-65-v2 transition-colors hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2'
                onClick={() => {
                  logTerminalClick('new_terminal');
                  model.createAndActiveTerminal();
                }}
              >
                <IncreaseIcon size={16} />
              </button>
            </div>
            <div className='flex shrink-0 items-center gap-1'>
              <IconButton
                icon={<SearchIcon size={16} />}
                tooltip={t`Search`}
                placement='bottom-end'
                className='!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2'
                onClick={handleSearch}
              />
              <IconButton
                icon={<ClosureIcon size={16} />}
                tooltip={t`Hide panel`}
                placement='bottom-end'
                className='!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2'
                onClick={handleClose}
              />
            </div>
          </div>
          <div className='min-h-0 flex-1 pb-2 pl-3'>
            <TerminalContainer ref={containerRef} terminal={activeTerminal} />
          </div>
        </div>
      </div>
    );
  }),
);
