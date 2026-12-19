import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { McpIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { mcpCacheService } from '@/services/MCPCacheService';
import { MCPUnauthorizedCard } from '../../assistant-message/MCPUnauthorizedCard';
import type { BaseToolProps } from '../../hooks/helpers';
import { ToolMediaFileList } from '../ToolMediaFileList';
import DefaultTool from '../default/DefaultTool';
import { getMcpToolPresentation } from './mcpToolPresentation';

const SAFE_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

type ToolResultImage = NonNullable<BaseToolProps['tool']['toolResultImages']>[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseUnauthorizedServerName(toolResult: unknown): string | null {
  let payload: unknown = toolResult;
  if (typeof toolResult === 'string') {
    try {
      payload = JSON.parse(toolResult);
    } catch {
      return null;
    }
  }
  if (!isRecord(payload)) return null;
  if (payload.error !== 'UNAUTHORIZED') return null;
  const serverName = payload.server_name;
  if (typeof serverName !== 'string') return null;
  const trimmed = serverName.trim();
  return trimmed ? trimmed : null;
}

function parseLoadingServerName(toolName: string): string | null {
  if (!toolName.startsWith('mcp_')) return null;
  const withoutPrefix = toolName.slice('mcp_'.length);
  const separatorIndex = withoutPrefix.indexOf('_');
  if (separatorIndex <= 0) return null;
  return withoutPrefix.slice(0, separatorIndex);
}

function shouldShowInlineAuthCard(serverName: string | null): serverName is string {
  if (!serverName) return false;
  const authState = mcpCacheService.getMCPAuthState(serverName);
  if (!authState?.supportsAuth) return false;
  return (
    authState.status === 'available' ||
    authState.status === 'awaiting_callback' ||
    authState.status === 'pending' ||
    authState.status === 'failed' ||
    authState.status === 'timed_out'
  );
}

const MCPTool: React.FC<BaseToolProps> = observer(({ tool }) => {
  useLingui();
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const unauthorizedServerName = parseUnauthorizedServerName(tool.toolResult);
  const loadingServerName = parseLoadingServerName(tool.toolName);

  if (!isLoading && unauthorizedServerName) {
    return <MCPUnauthorizedCard serverName={unauthorizedServerName} />;
  }

  if (isLoading && shouldShowInlineAuthCard(loadingServerName)) {
    return (
      <MCPUnauthorizedCard
        serverName={loadingServerName}
        onSkip={() => mcpCacheService.skipAuth(loadingServerName)}
      />
    );
  }

  const screenshots = (tool.toolResultImages ?? []).filter((img: ToolResultImage) =>
    SAFE_IMAGE_MIME_TYPES.has(img.mimeType),
  );
  const presentation = getMcpToolPresentation(tool.toolName, tool.toolResult, isError);

  const renderResult = () => (
    <div className='flex flex-col gap-3'>
      {presentation.resultText && (
        <div className='whitespace-pre-wrap break-words text-[13px] leading-5 text-black-clear-85-v2'>
          {presentation.resultText}
        </div>
      )}
      {screenshots.length > 0 && (
        <ToolMediaFileList
          files={screenshots.map((image: ToolResultImage, index: number) => ({
            base64: image.data,
            fileName: `mcp-image-${index + 1}.${image.mimeType === 'image/jpeg' ? 'jpg' : image.mimeType.split('/')[1] ?? 'png'}`,
            mimeType: image.mimeType,
          }))}
        />
      )}
    </div>
  );

  return (
    <DefaultTool
      tool={tool}
      renderLabel={() => (isLoading ? t`Using a connected tool` : presentation.label)}
      icon={<McpIcon size={14} className='text-black-clear-45-v2' />}
      renderResult={renderResult}
      hideParameters
      hideResultLabel
      disableExpansion={isLoading}
    />
  );
});

export default MCPTool;
