import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { IncreaseIcon, OpenFileIcon, ReduceIcon, RollbackLineIcon } from '@verdent/design/icons';
import type { GitFileChange } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { FileIcon } from '../FileIcon';
import { ActionButton, ActionButtonGroup } from './ActionButton';
import { renderGitStatusIcon } from './GitStatusIcon';

export interface GitFileItemProps {
  file: GitFileChange;
  selected: boolean;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
  onOpenFile: () => void;
  onStage: () => void;
  onUnstage: () => void;
  onDiscard?: () => void;
}

const normalizePath = (p: string) => (p.endsWith('/') ? p.slice(0, -1) : p);

const getFileName = (path: string) => {
  const parts = normalizePath(path).split('/');
  return parts[parts.length - 1];
};

const getFilePath = (path: string) => {
  const parts = normalizePath(path).split('/');
  if (parts.length <= 1) return '';
  return parts.slice(0, -1).join('/');
};

const isDirectory = (path: string) => path.endsWith('/');

export const GitFileItem = observer((props: GitFileItemProps) => {
  useLingui();
  const { file, selected, onClick, onOpenFile, onStage, onUnstage, onDiscard } = props;

  const fileName = getFileName(file.path);
  const filePath = getFilePath(file.path);

  const isDeleted =
    file.status === 'deleted' ||
    (file.status === 'conflicted' && ['DU', 'UD', 'DD'].includes(file.conflictType || ''));

  return (
    <div
      className={`flex items-center h-6 gap-1 -ml-[15px] pl-[27px] pr-[9px] py-0.5 rounded-[4px] transition-colors cursor-pointer select-none group ${
        selected ? 'bg-clear-200 hover:bg-clear-200' : 'hover:bg-clear-50'
      }`}
      onMouseDown={e => {
        if (e.button === 0) {
          e.preventDefault();
        }
      }}
      onClick={e => {
        if (e.button === 0) {
          onClick(e);
        }
      }}
      onContextMenu={e => {
        e.preventDefault();
      }}
      aria-label={`${file.path} • ${file.status}`}
    >
      <div className='min-w-0 flex items-center flex-1 h-[20px] leading-[20px]'>
        <FileIcon
          path={fileName}
          isDirectory={isDirectory(file.path)}
          size={14}
          className='flex-shrink-0'
        />
        <span
          className={`pl-[6px] text-[13px] text-clear-700 font-medium truncate ${isDeleted ? 'line-through' : ''}`}
        >
          {fileName}
        </span>
        {filePath && (
          <span
            className={`ml-[0.5em] flex-1 text-[13px] text-clear-500 truncate ${isDeleted ? 'line-through' : ''}`}
          >
            {filePath}
          </span>
        )}
      </div>

      <ActionButtonGroup forceVisible={selected}>
        <ActionButton Icon={OpenFileIcon} title={t`Open file`} onClick={onOpenFile} />
        {onDiscard && !file.staged && (
          <ActionButton Icon={RollbackLineIcon} title={t`Discard changes`} onClick={onDiscard} />
        )}
        {file.staged ? (
          <ActionButton Icon={ReduceIcon} title={t`Unstage changes`} onClick={onUnstage} />
        ) : (
          <ActionButton Icon={IncreaseIcon} title={t`Stage changes`} onClick={onStage} />
        )}
      </ActionButtonGroup>
      <div className='font-semibold flex-shrink-0 text-[13px] w-4 text-center'>
        {renderGitStatusIcon(file.status)}
      </div>
    </div>
  );
});
