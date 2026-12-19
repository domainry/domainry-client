import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ScrollShadow, Tooltip } from '@verdent/design';
import clsx from 'clsx';
import { DeleteIcon, TerminalIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { TerminalGroupModel } from '../../models/TerminalGroupModel';
import type { TerminalModel } from '../../models/TerminalModel';
import { logTerminalClick } from './logTerminal';

interface TerminalTabListProps {
  model: TerminalGroupModel;
  terminals: TerminalModel[];
  onClose?: () => void;
}

const TerminalTabList = observer(function TerminalTabList(props: TerminalTabListProps) {
  useLingui();
  const { model, terminals, onClose } = props;

  return (
    <div className='w-full h-full flex flex-col items-stretch gap-2 border-l border-[0.5px] border-black-clear-4-v2 bg-background-manager-background-v2 overflow-hidden'>
      <ScrollShadow
        className='flex flex-col items-stretch overflow-y-auto flex-grow-0 flex-shrink'
        hideScrollBar
        orientation='vertical'
      >
        {terminals.map((terminal, index) => {
          const active = terminal.id === model.activeTerminalId;
          return (
            <div
              key={terminal.id}
              className={clsx(
                'flex items-center gap-1 px-2 py-1 text-[12px] whitespace-nowrap select-none hover:bg-clear-50',
                active && 'bg-clear-100 hover:bg-clear-200',
              )}
              onClick={() => model.setActiveById(terminal.id)}
              role='button'
              tabIndex={0}
            >
              <TerminalIcon className='text-clear-700' size={14} />
              <span className='px-1 text-clear-800 flex-1 min-w-0 truncate'>{model.getDisplayName(terminal, index)}</span>
              <Tooltip content={t`Kill terminal`} closeDelay={0}>
                <div
                  className='p-0.5 text-clear-800 hover:text-clear-900 hover:bg-clear-300 rounded'
                  onClick={e => {
                    e.stopPropagation();
                    logTerminalClick('kill_terminal');
                    if (terminals?.length === 1) {
                      onClose?.();
                    }
                    model.killTerminal(terminal.id);
                  }}
                >
                  <DeleteIcon size={14} />
                </div>
              </Tooltip>
            </div>
          );
        })}
      </ScrollShadow>
    </div>
  );
});

export { TerminalTabList };
