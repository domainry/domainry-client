import type { GitFileChange } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useMemo } from 'react';
import AutoSizer from 'react-virtualized-auto-sizer';
import { FixedSizeList as List } from 'react-window';
import { GitFileItem } from './GitFileItem';

const ITEM_HEIGHT = 24;
const VIRTUALIZATION_THRESHOLD = 100;

export interface VirtualizedFileListProps {
  files: GitFileChange[];
  selectedPaths: Set<string>;
  onFileClick: (event: ReactMouseEvent<HTMLDivElement>, file: GitFileChange, index: number) => void;
  onOpenFile: (file: GitFileChange) => void;
  onStage: (file: GitFileChange) => void;
  onUnstage: (file: GitFileChange) => void;
  onDiscard?: (file: GitFileChange) => void;
}

interface VirtualListItemData {
  files: GitFileChange[];
  selectedPaths: Set<string>;
  onFileClick: (event: ReactMouseEvent<HTMLDivElement>, file: GitFileChange, index: number) => void;
  onOpenFile: (file: GitFileChange) => void;
  onStage: (file: GitFileChange) => void;
  onUnstage: (file: GitFileChange) => void;
  onDiscard?: (file: GitFileChange) => void;
}

const Row = observer(
  ({
    index,
    style,
    data,
  }: {
    index: number;
    style: React.CSSProperties;
    data: VirtualListItemData;
  }) => {
    const { files, selectedPaths, onFileClick, onOpenFile, onStage, onUnstage, onDiscard } = data;
    const file = files[index];

    return (
      <div style={style}>
        <GitFileItem
          file={file}
          selected={selectedPaths.has(file.path)}
          onClick={event => onFileClick(event, file, index)}
          onOpenFile={() => onOpenFile(file)}
          onStage={() => onStage(file)}
          onUnstage={() => onUnstage(file)}
          onDiscard={onDiscard ? () => onDiscard(file) : undefined}
        />
      </div>
    );
  },
);

export const VirtualizedFileList = observer((props: VirtualizedFileListProps) => {
  const { files, selectedPaths, onFileClick, onOpenFile, onStage, onUnstage, onDiscard } = props;

  const itemData = useMemo<VirtualListItemData>(
    () => ({
      files,
      selectedPaths,
      onFileClick,
      onOpenFile,
      onStage,
      onUnstage,
      onDiscard,
    }),
    [files, selectedPaths, onFileClick, onOpenFile, onStage, onUnstage, onDiscard],
  );

  // For small lists, render directly without virtualization
  if (files.length < VIRTUALIZATION_THRESHOLD) {
    return (
      <div className='space-y-0.5'>
        {files.map((file, index) => (
          <GitFileItem
            key={file.path}
            file={file}
            selected={selectedPaths.has(file.path)}
            onClick={event => onFileClick(event, file, index)}
            onOpenFile={() => onOpenFile(file)}
            onStage={() => onStage(file)}
            onUnstage={() => onUnstage(file)}
            onDiscard={onDiscard ? () => onDiscard(file) : undefined}
          />
        ))}
      </div>
    );
  }

  // Calculate max height: show at most ~20 items, then scroll
  const maxVisibleItems = 20;
  const listHeight = Math.min(files.length, maxVisibleItems) * ITEM_HEIGHT;

  return (
    <div style={{ height: listHeight }}>
      <AutoSizer>
        {({ width }) => (
          <List<VirtualListItemData>
            height={listHeight}
            itemCount={files.length}
            itemSize={ITEM_HEIGHT}
            width={width}
            overscanCount={5}
            itemData={itemData}
          >
            {Row}
          </List>
        )}
      </AutoSizer>
    </div>
  );
});
