import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Card, CardBody } from '@verdent/design';
import {
  ArrowDownAIcon,
  ArrowRightIcon,
  EditPlanWindowIcon,
  ExitIcon,
  LoadingIcon,
  McpIcon,
  PlusAddIcon,
  RefreshCwIcon,
  TrashIcon,
} from '@verdent/design/icons';
import { Button, cn, IconButton, Switch, Textarea, Tooltip } from '@verdent/design/v2';
import { MCPServer, MCPTool, MCPToolParam } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';

import { AlertIcon } from '../../generated/icons';
import { mcpCacheService } from '../../services/MCPCacheService';
import { ConfirmDialog } from './ConfirmDialog';
import { logMCPAction, logMCPAddNew, logMCPDisplay } from './logMCP';
import { MCPServerSummary } from './MCPServerSummary';
import { SettingsDetailHeader } from './SettingsComponents';
import { SettingsPageViewModel } from './SettingsPageViewModel';
import { useMCPServerStatusViewModel } from './useMCPServerStatusViewModel';

interface MCPCardProps {
  name: string;
  config: MCPServer;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  settingsPageVM: SettingsPageViewModel;
}

const mcpCardIconHoverClass =
  'text-black-clear-65-v2 opacity-0 pointer-events-none transition-opacity group-hover/mcp-card:opacity-100 group-hover/mcp-card:pointer-events-auto';

const MCPCard = observer(
  ({ name, config, enabled, onToggle, onEdit, settingsPageVM }: MCPCardProps) => {
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
    const [showRawError, setShowRawError] = useState(false);

    const isExpanded = settingsPageVM.isExpanded(name);
    const {
      mcpStatus,
      mcpAuthState,
      isLoadingTools,
      isAuthVerificationInProgress,
      isAuthExchangeSpinnerVisible,
      needsAuth,
      isOAuthAuthenticated,
      localMcpServerUnreachable,
      statusSummaryText,
      statusBadgeClass,
    } = useMCPServerStatusViewModel({
      name,
      serverUrl: config.url,
      serverConfig: config,
      enabled,
    });

    const handleToggleExpand = () => {
      settingsPageVM.toggleExpanded(name);
    };

    const handleRefresh = () => {
      logMCPAction('refresh', name, config);
      settingsPageVM.refreshFor(name);
    };

    const handleAuth = () => {
      logMCPAction('auth', name, config);
      settingsPageVM.startAuthFor(name);
    };

    const handleEdit = () => {
      logMCPAction('edit', name, config);
      onEdit();
    };

    const handleToggle = (newEnabled: boolean) => {
      logMCPAction('switch', name, config);
      onToggle(newEnabled);
    };

    const handleLogout = () => {
      logMCPAction('logout', name, config);
      settingsPageVM.logoutFor(name);
    };

    const handleDelete = () => {
      setIsDeleteConfirmOpen(true);
    };

    const handleConfirmDelete = async () => {
      logMCPAction('delete', name, config);
      await settingsPageVM.deleteMCPServer(name);
      setIsDeleteConfirmOpen(false);
    };

    useEffect(() => {
      if (!mcpStatus?.error?.cause) {
        setShowRawError(false);
      }
    }, [mcpStatus?.error?.cause]);

    const formatParameters = (parameters: Record<string, MCPToolParam>) => {
      return (
        <ul className='font-light text-xs list-disc list-inside space-y-1' data-testid='mcpsection-ul'>
          {Object.entries(parameters).map(([key, value]) => (
            <li key={key} data-testid={`mcpsection-li-${key}`}>
              {key}: {value.description}
            </li>
          ))}
        </ul>
      );
    };

    // Tool chip component
    const ToolChip = ({ tool }: { tool: MCPTool }) => (
      <Tooltip
        content={
          <div className='text-xs max-w-sm space-y-2 text-clear-800'>
            <div className='font-normal'>{tool.description || t`No description`}</div>
            {tool.parameters && (
              <>
                <div className='text-xs font-medium'>
                  <Trans>Parameters:</Trans>
                </div>
                {formatParameters(tool.parameters)}
              </>
            )}
          </div>
        }
        placement='top'
        className='max-w-none bg-[rgba(255,255,255,0.95)] dark:bg-[rgba(52,52,52,0.95)]'
      >
        <span className='rounded border border-black-clear-4-v2 bg-black-clear-2-v2 px-1 text-xs text-clear-600'>
          {tool.name}
        </span>
      </Tooltip>
    );

    // Disabled tool chip component
    const DisabledToolChip = ({ tool }: { tool: MCPTool }) => (
      <Tooltip
        content={
          <div className='text-xs max-w-sm space-y-2 text-clear-800'>
            <div className='font-medium'>
              <Trans>Disabled</Trans>
            </div>
            {tool.description && <div className='font-normal'>{tool.description}</div>}
            {tool.disabled_reason && <div className='font-normal'>{tool.disabled_reason}</div>}
          </div>
        }
        placement='top'
        className='max-w-none bg-[rgba(255,255,255,0.95)] dark:bg-[rgba(52,52,52,0.95)]'
      >
        <span className='rounded border border-black-clear-4-v2 bg-black-clear-2-v2 px-1 text-xs text-clear-600'>
          {tool.name}
        </span>
      </Tooltip>
    );
    return (
      <Card
        className='border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2 !rounded-[12px]'
        shadow='none'
      >
        <CardBody className='p-3 space-y-2'>
          {/* Main card header */}
          <div className='group/mcp-card flex flex-row items-center justify-between'>
            <MCPServerSummary
              name={name}
              statusSummary={
                <>
                  {statusSummaryText}
                  {isExpanded ? (
                    <ArrowDownAIcon className='w-4 h-4' />
                  ) : (
                    <ArrowRightIcon className='w-4 h-4' />
                  )}
                </>
              }
              statusBadgeClass={statusBadgeClass}
              onSummaryClick={handleToggleExpand}
            />

            {/* Right side controls */}
            <div className='flex items-center gap-2'>
              {/* 等待鉴权（浏览器 OAuth / pending）时不展示刷新与编辑 */}
              {!isAuthVerificationInProgress && (
                <>
                  <IconButton
                    icon={<RefreshCwIcon size={16} />}
                    size={24}
                    tooltip={t`Refresh`}
                    className={cn(
                      'transition-none',
                      mcpCardIconHoverClass,
                      isLoadingTools && '!pointer-events-auto !opacity-100',
                    )}
                    onPress={handleRefresh}
                    isLoading={isLoadingTools}
                    isDisabled={!enabled}
                  />
                  <IconButton
                    icon={<EditPlanWindowIcon size={16} />}
                    size={24}
                    tooltip={t`Edit`}
                    className={cn('transition-none', mcpCardIconHoverClass)}
                    onPress={handleEdit}
                  />
                </>
              )}

              {/* Logout button - only for OAuth authenticated servers */}
              {isOAuthAuthenticated && (
                <IconButton
                  icon={<ExitIcon size={16} />}
                  size={24}
                  tooltip={t`Logout`}
                  className={cn('transition-none', mcpCardIconHoverClass)}
                  onPress={handleLogout}
                  isDisabled={isLoadingTools || isAuthVerificationInProgress}
                />
              )}

              {/* Delete 在 Connect 左侧；需鉴权时与 Connect 成组展示 */}
              <IconButton
                icon={<TrashIcon size={16} />}
                size={24}
                tooltip={t`Delete`}
                className={cn('transition-none', mcpCardIconHoverClass)}
                onPress={handleDelete}
              />

              {needsAuth && (
                <Button
                  size={24}
                  variant='secondary'
                  className={cn(
                    'min-w-12 px-3 font-semibold transition-none',
                    // 与 MCPUnauthorizedCard 一致：deeplink 前不转圈；换 token 阶段再显示 loading
                    isAuthExchangeSpinnerVisible && 'inline-flex items-center gap-1',
                  )}
                  onPress={handleAuth}
                  isDisabled={isLoadingTools || isAuthVerificationInProgress}
                >
                  {isAuthExchangeSpinnerVisible && (
                    <LoadingIcon
                      className='h-[15px] w-[15px] shrink-0 animate-spin text-black-clear-65-v2'
                      aria-hidden
                    />
                  )}
                  {t`Connect`}
                </Button>
              )}

              {/* Switch */}
              <Switch size='sm' isSelected={enabled} onValueChange={handleToggle} />
            </div>
          </div>

          {enabled && isExpanded && (
            <div className='space-y-3'>
              {/* Command section */}
              <div>
                <div className='text-xs text-clear-600 mb-2'>
                  <Trans>Command</Trans>
                </div>
                <div className='text-xs font-mono text-clear-800'>
                  {config.url ? (
                    <div>
                      <div>URL: {config.url}</div>
                      {config.headers && Object.keys(config.headers).length > 0 && (
                        <div>Headers: {Object.keys(config.headers).join(', ')}</div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div>
                        {config.command} {config.args?.join(' ')}
                      </div>
                      {config.env && Object.keys(config.env).length > 0 && (
                        <div>Environment: {Object.keys(config.env).join(', ')}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Error display */}
              {mcpStatus?.error && (
                <>
                  <div className='-mx-3 border-t border-clear-100'></div>
                  <div className='space-y-2'>
                    <div className='flex items-start gap-2'>
                      <AlertIcon className='w-4 h-4 text-yellow-500 mt-0.5 flex-shrink-0' />
                      <div className='flex flex-col gap-1 text-xs text-clear-800 flex-1'>
                        {mcpAuthState?.supportsAuth &&
                          (mcpAuthState.status === 'available' ||
                            mcpAuthState.status === 'failed' ||
                            mcpAuthState.status === 'timed_out' ||
                            mcpAuthState.status === 'pending' ||
                            mcpAuthState.status === 'awaiting_callback') && (
                            <div className='font-medium text-clear-700'>
                              {mcpAuthState.status === 'awaiting_callback'
                                ? t`Complete authorization in your browser`
                                : mcpAuthState.status === 'pending'
                                  ? t`Authentication is in progress`
                                  : t`Authentication may be required for this server`}
                            </div>
                          )}
                        {localMcpServerUnreachable && (
                          <div className='font-medium text-clear-700'>
                            {t`Local MCP service is not running. Start the local app or server and try again.`}
                          </div>
                        )}
                        <div>
                          <Trans>Error: {mcpStatus.error.cause}</Trans>
                        </div>
                        {mcpStatus.error.solution && (
                          <div className='flex items-start gap-2'>
                            <span className='flex-1'>{mcpStatus.error.solution}</span>
                            {mcpStatus.rawError && (
                              <button
                                className='text-primary-500 hover:text-primary-600 underline cursor-pointer'
                                onClick={() => setShowRawError(!showRawError)}
                               data-testid='mcpsection-button'>
                                {showRawError ? t`Hide` : t`Detail`}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Raw error details */}
                    {showRawError && mcpStatus.rawError && (
                      <div className='mt-2 pl-6'>
                        <div className='text-[11px] text-clear-500 mb-1'>
                          <Trans>Raw error output:</Trans>
                        </div>
                        <pre className='text-[11px] font-mono p-2 bg-clear-50 border border-clear-200 rounded max-h-60 overflow-auto text-clear-600 whitespace-pre-wrap break-words'>
                          {mcpStatus.rawError}
                        </pre>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Tools section */}
              {mcpStatus?.tools &&
                Object.keys(mcpStatus.tools).length > 0 &&
                (() => {
                  const allTools = Object.values(mcpStatus.tools);
                  const enabledTools = allTools.filter(tool => !tool.disabled);
                  const disabledTools = allTools.filter(tool => tool.disabled);

                  return (
                    <>
                      {enabledTools.length > 0 && (
                        <div>
                          <div className='text-xs text-clear-600 mb-2'>
                            <Trans>Tools ({enabledTools.length})</Trans>
                          </div>
                          <div className='flex flex-wrap gap-2'>
                            {enabledTools.map(tool => (
                              <ToolChip key={tool.name} tool={tool} />
                            ))}
                          </div>
                        </div>
                      )}

                      {disabledTools.length > 0 && (
                        <div>
                          <div className='text-xs text-clear-600 mb-2'>
                            <Trans>Disabled tools ({disabledTools.length})</Trans>
                          </div>
                          <div className='flex flex-wrap gap-2'>
                            {disabledTools.map(tool => (
                              <DisabledToolChip key={tool.name} tool={tool} />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
            </div>
          )}
          <ConfirmDialog
            isOpen={isDeleteConfirmOpen}
            onClose={() => setIsDeleteConfirmOpen(false)}
            title={t`Delete this item? This can’t be undone.`}
            description={t`This action cannot be undone. Once deleted, the item will be permanently removed.`}
            confirmLabel={t`Delete`}
            cancelLabel={t`Cancel`}
            onConfirm={handleConfirmDelete}
          />
        </CardBody>
      </Card>
    );
  },
);

interface MCPSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const MCPSection = observer(({ settingsPageVM }: MCPSectionProps) => {
  useLingui();
  const [isSaving, setIsSaving] = useState(false);

  const { mcpEditing } = settingsPageVM;
  const { mode, editingServer, editingConfig, showDiscardConfirm } = mcpEditing;

  useEffect(() => {
    void mcpCacheService.syncStatusFromMain().catch(error => {
      console.error('Failed to sync MCP status when opening settings:', error);
    });
  }, []);

  // Handle add server request from header
  useEffect(() => {
    if (settingsPageVM.addMCPServerRequest) {
      handleAddServer();
      settingsPageVM.addMCPServerRequest = false;
    }
  }, [settingsPageVM.addMCPServerRequest]);

  // Scroll to top when entering edit mode
  useEffect(() => {
    if (mode === 'edit') {
      const scrollContainer = document.querySelector(
        '[data-settings-content-scroll] [data-overlayscrollbars-viewport]',
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = 0;
      }
    }
  }, [mode]);

  // Display telemetry - only trigger once on initial load
  const displayLoggedRef = useRef(false);
  useEffect(() => {
    if (displayLoggedRef.current) return;
    displayLoggedRef.current = true;
    logMCPDisplay(settingsPageVM.mcpConfig.mcpServers || {});
  }, []);

  const handleToggleServer = async (serverName: string, enabled: boolean) => {
    await settingsPageVM.toggleMCPServer(serverName, enabled);
  };

  const handleEditServer = (serverName: string) => {
    const serverConfig = settingsPageVM.mcpConfig.mcpServers?.[serverName];
    if (serverConfig) {
      const config = JSON.stringify(
        {
          mcpServers: {
            [serverName]: serverConfig,
          },
        },
        null,
        2,
      );
      settingsPageVM.startMCPEdit(serverName, config);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingServer) return;

    try {
      setIsSaving(true);
      const parsedConfig = JSON.parse(editingConfig);

      // Check if this is wrapped with mcpServers
      if (parsedConfig.mcpServers && typeof parsedConfig.mcpServers === 'object') {
        // Extract servers from mcpServers wrapper and merge them
        const serversToMerge = parsedConfig.mcpServers;

        // If editing a specific server, handle rename/update
        if (editingServer === 'new-server') {
          // Adding new servers - merge all servers from the JSON
          await settingsPageVM.mergeServers(serversToMerge);
        } else {
          // Editing existing server - check if name changed
          const serverNames = Object.keys(serversToMerge);
          if (serverNames.length === 1) {
            const newServerName = serverNames[0];
            const serverConfig = serversToMerge[newServerName];

            await settingsPageVM.updateMCPServer(editingServer, newServerName, serverConfig);
          } else {
            // Multiple servers in edit mode - merge them all
            await settingsPageVM.mergeServers(serversToMerge);
          }
        }
      } else {
        // Legacy format without mcpServers wrapper (shouldn't happen with new format)
        const serverNames = Object.keys(parsedConfig);
        if (serverNames.length !== 1) {
          settingsPageVM.showErrorToast(
            'Invalid configuration: Expected exactly one server in legacy format',
          );
          return;
        }

        const newServerName = serverNames[0];
        const serverConfig = parsedConfig[newServerName] as MCPServer;

        await settingsPageVM.updateMCPServer(editingServer, newServerName, serverConfig);
      }

      settingsPageVM.exitMCPEdit();
    } catch (error) {
      settingsPageVM.showErrorToast(
        `Failed to save MCP server: ${error instanceof Error ? error.message : 'Invalid JSON format'}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    settingsPageVM.requestExitMCPEdit();
  };

  const handleAddServer = () => {
    logMCPAddNew();
    settingsPageVM.startMCPEdit('new-server', '');
  };

  const servers = settingsPageVM.getVisibleUserMCPServers();

  // Validate if config can be saved
  const canSave = (() => {
    if (!editingConfig.trim()) return false;
    try {
      JSON.parse(editingConfig);
      return true;
    } catch {
      return false;
    }
  })();

  return (
    <>
      <div className='relative'>
        {/* List View */}
        <div
          className={`transition-all duration-200 ease-in-out ${
            mode === 'list'
              ? 'opacity-100 translate-x-0'
              : 'opacity-0 -translate-x-6 pointer-events-none absolute inset-0'
          }`}
        >
          <div className='space-y-4'>
            {/* Add Server Button */}
            <div className='flex items-center justify-between'>
              <h3 className='px-0.5 text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                <Trans>Installed MCP</Trans>
              </h3>
              <Button
                variant='brand'
                size={32}
                onPress={handleAddServer}
                endContent={<PlusAddIcon size={14} />}
              >
                <Trans>Add server</Trans>
              </Button>
            </div>

            {/* Server Cards */}
            {servers.length > 0 ? (
              <div className='space-y-2'>
                {servers.map(([name, config]) => (
                  <MCPCard
                    key={name}
                    name={name}
                    config={config}
                    enabled={config.enabled !== false}
                    onToggle={enabled => handleToggleServer(name, enabled)}
                    onEdit={() => handleEditServer(name)}
                    settingsPageVM={settingsPageVM}
                  />
                ))}
              </div>
            ) : (
              <div
                className='flex flex-col items-center justify-center px-4 text-center'
                style={{ minHeight: 'calc((74px + 8px) * 5 - 8px)' }}
              >
                <McpIcon size={24} className='mb-3 text-black-clear-25-v2' />
                <p className='text-[13px] leading-5 text-black-clear-45-v2'>
                  <Trans>No MCP servers configured</Trans>
                </p>
                <p className='mt-1 text-[12px] leading-[18px] text-black-clear-35-v2'>
                  <Trans>Click "Add server" to add your first MCP server.</Trans>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Edit View */}
        <div
          className={`transition-all duration-200 ease-in-out ${
            mode === 'edit'
              ? 'opacity-100 translate-x-0'
              : 'opacity-0 translate-x-6 pointer-events-none absolute inset-0'
          }`}
        >
          {mode === 'edit' && (
            <div className='space-y-5'>
              <SettingsDetailHeader
                title={editingServer === 'new-server' ? t`Add MCP server` : t`Edit MCP server`}
                backLabel={t`Back`}
                onBack={handleCancelEdit}
                trailing={
                  <div className='flex gap-2'>
                  <Button
                    size={32}
                    variant='secondary'
                    onPress={handleCancelEdit}
                    isDisabled={isSaving}
                  >
                    <Trans>Cancel</Trans>
                  </Button>
                  <Button
                    size={32}
                    variant='primary'
                    onPress={handleSaveEdit}
                    isLoading={isSaving}
                    isDisabled={!canSave}
                  >
                    <Trans>Save</Trans>
                  </Button>
                  </div>
                }
              />

              <div className='flex flex-col gap-2'>
                <label className='text-xs text-clear-700' data-testid='mcpsection-label-please-copy-the-configuration'>
                  <Trans>
                    Please copy the configuration JSON from the MCP server's introduction page
                    (preferably use NPX or UVX configuration) and paste it into the input field.
                  </Trans>
                </label>
                <Textarea
                  value={editingConfig}
                  onValueChange={value => settingsPageVM.setMCPEditingConfig(value)}
                  minRows={20}
                  maxRows={25}
                  placeholder={`{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": [
        "-y",
        "@upstash/context7-mcp"
      ]
    }
  }
}`}
                  classNames={{ input: 'font-mono' }}
                  isDisabled={isSaving}
                />
              </div>

              {/* Quick Add Buttons - Only show when adding new server */}
              {editingServer === 'new-server' && (
                <div className='space-y-2'>
                  <div className='text-xs text-clear-600'>
                    <Trans>Add popular MCP servers:</Trans>
                  </div>
                  <div className='flex gap-2 flex-wrap'>
                    <Button
                      size={28}
                      variant='secondary'
                      onPress={() => {
                        const playwrightConfig = JSON.stringify(
                          {
                            mcpServers: {
                              'chrome-devtools': {
                                command: 'npx',
                                args: ['chrome-devtools-mcp@latest'],
                              },
                            },
                          },
                          null,
                          2,
                        );
                        settingsPageVM.setMCPEditingConfig(playwrightConfig);
                      }}
                    >
                      {t`Chrome DevTools`}
                    </Button>
                    <Button
                      size={28}
                      variant='secondary'
                      onPress={() => {
                        const context7Config = JSON.stringify(
                          {
                            mcpServers: {
                              context7: {
                                command: 'npx',
                                args: ['-y', '@upstash/context7-mcp'],
                              },
                            },
                          },
                          null,
                          2,
                        );
                        settingsPageVM.setMCPEditingConfig(context7Config);
                      }}
                    >
                      {t`Context7`}
                    </Button>
                    <Button
                      size={28}
                      variant='secondary'
                      onPress={() => {
                        const playwrightConfig = JSON.stringify(
                          {
                            mcpServers: {
                              playwright: {
                                command: 'npx',
                                args: ['@playwright/mcp@latest'],
                              },
                            },
                          },
                          null,
                          2,
                        );
                        settingsPageVM.setMCPEditingConfig(playwrightConfig);
                      }}
                    >
                      {t`Playwright`}
                    </Button>
                    <Button
                      size={28}
                      variant='secondary'
                      onPress={() => {
                        const deepWikiConfig = JSON.stringify(
                          {
                            mcpServers: {
                              'mcp-deepwiki': {
                                command: 'npx',
                                args: ['-y', 'mcp-deepwiki@latest'],
                              },
                            },
                          },
                          null,
                          2,
                        );
                        settingsPageVM.setMCPEditingConfig(deepWikiConfig);
                      }}
                    >
                      {t`DeepWiki`}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        onClose={() => settingsPageVM.closeMCPDiscardDialog()}
        title={t`Discard unsaved changes?`}
        description={t`You have unsaved changes. Are you sure you want to discard them?`}
        confirmLabel={t`Discard`}
        cancelLabel={t`Cancel`}
        onConfirm={() => settingsPageVM.confirmDiscardMCPEditing()}
      />
    </>
  );
});
