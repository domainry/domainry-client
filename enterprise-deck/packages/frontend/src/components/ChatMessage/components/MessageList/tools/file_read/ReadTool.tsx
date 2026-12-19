import styled from '@emotion/styled';
import { isNil } from 'lodash-es';
import React from 'react';
import { LeftEllipsis } from '@/components/LeftEllipsis';
import ShinyText from '@/components/ShinyText';
import { ToolIcon } from '@/components/ToolIcon/ToolIcon';
import type { ToolPropsForName } from '../../hooks/helpers';
import { useOpenToolFile } from '../../hooks/useOpenToolFile';
import { useRelativeFilePath } from '../../hooks/useRelativeFilePath';

const Container = styled.div`
  width: 100%;
  background-color: transparent;
`;

const Header = styled.div<{ $clickable?: boolean }>`
  display: flex;
  align-items: center;
  color: var(--color-black-clear-45-v2);
  cursor: ${props => (props.$clickable ? 'pointer' : 'default')};
  user-select: none;
  transition: color 0.2s ease;

  &:hover {
    color: ${props =>
      props.$clickable
        ? 'var(--color-black-clear-65-v2)'
        : 'var(--color-black-clear-45-v2)'};

    .icon-read {
      color: ${props =>
        props.$clickable
          ? 'var(--color-black-clear-65-v2)'
          : 'var(--color-black-clear-45-v2)'};
    }
  }
`;

const ReadTool: React.FC<ToolPropsForName<'file_read'>> = React.memo(({ tool }) => {
  const filePath = tool.toolInput?.file_path;
  const isPdf = filePath?.toLowerCase().endsWith('.pdf');
  const startLine =
    tool.toolInput?.offset ?? tool.toolInput?.start_line ?? tool.toolInput?.page_offset;
  const maxLines = tool.toolInput?.limit ?? tool.toolInput?.max_lines ?? tool.toolInput?.page_limit;
  const fileNameShowName = useRelativeFilePath(filePath, tool.toolStatus === 'streaming');
  const showFileName = !!fileNameShowName;
  const { canOpenFile, openFile } = useOpenToolFile(filePath, startLine, maxLines);
  const isError = tool.toolStatus === 'error';
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const prefix = isPdf ? 'P' : 'L';

  if (!filePath) {
    return null;
  }

  return (
    <Container style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <Header
        $clickable={canOpenFile}
        onClick={canOpenFile ? openFile : undefined}
        className='[&>span]:min-w-0 [&>span]:max-w-full'
      >
        <ToolIcon toolName={tool.toolName} className='size-[14px] flex-none' />
        {showFileName && (
          <LeftEllipsis
            tooltip={fileNameShowName}
            className='ml-1 flex-1 min-w-0 text-[14px] leading-5'
          >
            {isLoading ? (
              <ShinyText>
                {fileNameShowName}
                {!isNil(startLine) && ` ${prefix}${startLine}`}
                {!isNil(maxLines) &&
                  !isNil(startLine) &&
                  ` - ${prefix}${startLine + maxLines - 1}`}
              </ShinyText>
            ) : (
              <>
                {fileNameShowName}
                {!isNil(startLine) && ` ${prefix}${startLine}`}
                {!isNil(maxLines) &&
                  !isNil(startLine) &&
                  ` - ${prefix}${startLine + maxLines - 1}`}
              </>
            )}
          </LeftEllipsis>
        )}
        {isError && (
          <div className='h-[4px] w-[4px] rounded-full bg-danger-500 flex-none ml-3'></div>
        )}
      </Header>
    </Container>
  );
});

export default ReadTool;
