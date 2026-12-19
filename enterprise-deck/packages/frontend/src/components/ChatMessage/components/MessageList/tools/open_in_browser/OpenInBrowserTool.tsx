import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { EarthIcon } from '@verdent/design/icons';
import React, { useCallback } from 'react';
import type { ToolPropsForName } from '../../hooks/helpers';
import { useOpenInBrowserPreview } from './useOpenInBrowserPreview';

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

const OpenInBrowserTool: React.FC<ToolPropsForName<'open_in_browser' | 'web_open_in_browser'>> = React.memo(({ tool }) => {
  useLingui();
  const { rawUrl, title, url, resolvedUrl, isLoading, isError, openPreview } =
    useOpenInBrowserPreview(tool);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (!resolvedUrl) return;
      openPreview(resolvedUrl);
    },
    [resolvedUrl, openPreview],
  );

  const displayText = React.useMemo(() => {
    if (isLoading) {
      return rawUrl ? t`Opening ${rawUrl}` : t`Opening`;
    }
    return title || url || rawUrl;
  }, [isLoading, rawUrl, title, url]);

  if (!displayText) {
    return null;
  }

  return (
    <Container>
      <UrlSection
        href={isLoading || !url ? undefined : url}
        onClick={isLoading || !url ? undefined : handleClick}
        as={isLoading || !url ? 'div' : 'a'}
      >
        <UrlTitle className='url-title'>
          <EarthIcon size={14} />
          <div className='url-title-text mr-1'>{displayText}</div>
        </UrlTitle>
      </UrlSection>
    </Container>
  );
});

OpenInBrowserTool.displayName = 'OpenInBrowserTool';

export default OpenInBrowserTool;
