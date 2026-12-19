import { FileIcon } from '@/components/FileIcon';
import { LeftEllipsis } from '@/components/LeftEllipsis';
import styled from '@emotion/styled';
import clsx from 'clsx';
import { DiffCount, DiffResult } from './DiffCount';

export interface FlatFileDiffLineProps extends React.HTMLAttributes<HTMLDivElement> {
  filePath: string;
  displayName: string;
  diff: DiffResult | undefined;
  iconOverride?: React.ReactNode;
  iconSize?: number;
}

export const FlatFileDiffLine: React.FC<FlatFileDiffLineProps> = ({
  filePath,
  displayName,
  diff,
  iconOverride,
  iconSize = 13,
  ...props
}) => {
  return (
    <Container {...props}>
      <div
        className='flex flex-none items-center justify-center'
        style={{ width: iconSize, height: iconSize }}
      >
        {iconOverride || (
          <FileIcon className='flex-none' path={filePath} isDirectory={false} size={iconSize} />
        )}
      </div>
      <div className='file-path [&>span]:min-w-0 [&>span]:max-w-full'>
        <LeftEllipsis
          className={clsx(
            'file-name ml-1 text-[11px] flex-1 min-w-0',
            diff?.isDelete && 'deletion',
          )}
          tooltip={filePath}
          alwaysShowTooltip
        >
          {displayName}
        </LeftEllipsis>
        {diff && <DiffCount diff={diff} />}
      </div>
    </Container>
  );
};

export const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  overflow: hidden;

  .file-path {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
    color: var(--color-clear-800);
    display: flex;
    overflow: hidden;

    span {
      unicode-bidi: embed;
    }

    .file-name {
      flex: 0 1 auto;
    }

    .deletion {
      text-decoration: line-through;
      color: var(--color-clear-600);
    }
  }
`;
