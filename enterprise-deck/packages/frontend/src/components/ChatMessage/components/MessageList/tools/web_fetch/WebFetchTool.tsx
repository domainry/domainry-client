import { useLingui } from '@lingui/react';
import styled from '@emotion/styled';
import { EarthIcon } from '@verdent/design/icons';
import React, { useCallback } from 'react';
import { t } from '@lingui/core/macro';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import ShinyText from '@/components/ShinyText';
import type { ToolPropsForName } from '../../hooks/helpers';

const Container = styled.div`
  width: 100%;
  padding: var(--tool-row-block-padding, 4px) 0;
`;

const UrlSection = styled.a`
  position: relative;
  width: 100%;
  outline: none;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  color: var(--color-black-clear-45-v2);

  &[href] {
    color: var(--color-status-info-info-hover-v2);
    cursor: pointer;

    &:hover {
      color: var(--color-status-info-info-hover-v2);

      .url-title-text {
        text-decoration: underline;
      }
    }
  }

  &:focus-visible {
    border-radius: 4px;
    box-shadow: 0 0 0 2px var(--color-status-info-info-transparent-v2);
  }
`;

const UrlTitle = styled.div`
  position: relative;
  width: 100%;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: inherit;

  svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }

  .url-title-text {
    font-weight: 400;
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

function getSafeHttpUrl(url: string): string | null {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:'
      ? parsedUrl.href
      : null;
  } catch {
    return null;
  }
}

const WebFetchTool: React.FC<ToolPropsForName<'web_fetch'>> = React.memo(({ tool }) => {
  useLingui();
  const url = tool.toolInput?.url || '';
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const safeUrl = React.useMemo(() => getSafeHttpUrl(url), [url]);
  const canOpenUrl = !isLoading && !isError && safeUrl !== null;

  const displayText = React.useMemo(() => {
    if (isLoading) {
      return url ? t`Fetching ${url}` : t`Fetching`;
    }
    return url;
  }, [isLoading, url]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (!safeUrl) return;
      openUrlInPreview({ url: safeUrl });
    },
    [safeUrl],
  );

  if (!displayText) {
    return null;
  }

  return (
    <Container>
      <UrlSection
        href={canOpenUrl ? safeUrl : undefined}
        onClick={canOpenUrl ? handleClick : undefined}
        as={canOpenUrl ? 'a' : 'div'}
      >
        <UrlTitle className='url-title'>
          <EarthIcon size={14} />
          <div className='url-title-text mr-1'>
            {isLoading ? <ShinyText>{displayText}</ShinyText> : displayText}
          </div>
        </UrlTitle>
      </UrlSection>
    </Container>
  );
});

export default WebFetchTool;
