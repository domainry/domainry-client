import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, cn } from '@verdent/design';
import { PlusAddIcon, SearchIcon } from '@verdent/design/icons';
import { Button as ButtonV2, Input, Switch, Tooltip } from '@verdent/design/v2';
import type { GlobalLspInfo } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';

import {
  LspAiIcon,
  LspInfoIcon,
  LspLoadingIcon,
  LspSearchIcon,
  LspSettingIconIcon,
} from '../../generated/icons';
import { appController } from '../../models/AppController';
import { aiResolveService } from '../../services/AIResolveService';
import { ipcService } from '../../services/IPCService';
import { CatalogTabs } from '../Sidebar/CatalogTabs';
import { toastController } from '../Toast';
import {
  settingsCatalogTabsClassName,
  settingsSearchInputClassNames,
} from './SettingsComponents';
import type { SettingsPageViewModel } from './SettingsPageViewModel';
import './LspSection.css';

const highlightMatch = (text: string, query: string): React.ReactNode => {
  if (!query.trim()) return text;

  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <span key={i} className='text-status-success-success-v2'>
        {part}
      </span>
    ) : (
      part
    ),
  );
};

interface LspSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const LspSection = observer(({ settingsPageVM }: LspSectionProps) => {
  useLingui();
  const [lspInfo, setLspInfo] = useState<GlobalLspInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [search, setSearch] = useState('');

  const [localLogs, setLocalLogs] = useState<string>();
  const [installing, setInstalling] = useState<Set<string>>(new Set());
  const [uninstalling, setUninstalling] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Map<string, string>>(new Map());

  // Sync search from external navigation
  useEffect(() => {
    if (settingsPageVM.lspSearchQuery) {
      setSearch(settingsPageVM.lspSearchQuery);
    }
  }, [settingsPageVM.lspSearchQuery]);

  const loadLspInfo = useCallback(async () => {
    setIsLoading(true);
    try {
      // Pass active project ID to include custom languages from project config
      const projectId = appController.activeProject?.id;
      const info = await ipcService.lsp.getGlobalLspInfo(projectId);
      setLspInfo(info);

      // Sync installing state from backend
      const backendInstalling = new Set(
        info.languages.filter(l => l.installing).map(l => l.language),
      );
      setInstalling(backendInstalling);
    } catch (error) {
      console.error('Failed to load LSP info:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLspInfo();
  }, [loadLspInfo]);

  // 定期刷新 lspInfo 来检测安装完成（当有 installing 状态时）
  useEffect(() => {
    // Only poll when there are pending operations
    if (installing.size === 0 && uninstalling.size === 0) return;

    const interval = setInterval(async () => {
      try {
        const projectId = appController.activeProject?.id;
        const info = await ipcService.lsp.getGlobalLspInfo(projectId);
        setLspInfo(info);

        // Build a Map for O(1) lookup
        const langMap = new Map(info.languages.map(lang => [lang.language, lang]));

        // Check installing languages
        setInstalling(prev => {
          const next = new Set(prev);
          for (const lang of prev) {
            const langInfo = langMap.get(lang);
            if (!langInfo) continue;

            // Success: installed
            if (langInfo.installed) {
              console.log(`[LspSection] ${lang} installation completed`);
              next.delete(lang);
            }
            // Failure: has error
            else if (langInfo.lastError) {
              console.log(`[LspSection] ${lang} installation failed: ${langInfo.lastError}`);
              next.delete(lang);
            }
          }
          return next;
        });

        // Check uninstalling languages
        setUninstalling(prev => {
          const next = new Set(prev);
          for (const lang of prev) {
            const langInfo = langMap.get(lang);
            if (!langInfo) continue;

            // Uninstall completed: not installed anymore
            if (!langInfo.installed) {
              console.log(`[LspSection] ${lang} uninstallation completed`);
              next.delete(lang);
            }
          }
          return next;
        });
      } catch (error) {
        console.error('[LspSection] Failed to poll LSP info:', error);
      }
    }, 2000); // Poll every 2 seconds

    return () => clearInterval(interval);
  }, [installing.size, uninstalling.size]);

  // Open global LSP config file in Verdent's internal editor
  const handleEditConfig = async () => {
    try {
      // Check if there's an active project (required for internal editor)
      const activeProject = appController.activeProject;
      if (!activeProject) {
        // Fallback to system editor if no project is open
        const configPath = await ipcService.lsp.ensureGlobalConfigFile();
        await ipcService.file.openPath(configPath);
        return;
      }

      // Ensure config file exists and get absolute path
      const configPath = await ipcService.lsp.ensureGlobalConfigFile();

      // Close settings modal first
      appController.events.emit('settings:close');

      // Open in internal editor
      activeProject.activeSessionLayout.openFileEditorTab(configPath);
    } catch (error) {
      console.error('Failed to open config file:', error);
    }
  };

  // Read logs and send to AI for analysis
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const handleAIAnalyze = async () => {
    if (!aiResolveService.isAvailable) {
      console.warn('AI Analyze requires an active project');
      return;
    }

    setIsAnalyzing(true);
    try {
      const logs = await ipcService.lsp.readRecentLogs(100);

      const success = aiResolveService.fillDraft({
        title: 'LSP logs analysis',
        message: logs,
        context: `Log file: ${lspInfo?.logPath ?? 'unknown'}\nPlease analyze these LSP (Language Server Protocol) logs and identify any issues or errors.`,
        source: 'LspSection',
      });
      if (success) {
        appController.events.emit('settings:close');
      } else {
        toastController.error({ title: t`Failed to fill draft. Please try again.` });
      }
    } catch (error) {
      console.error('Failed to analyze logs:', error);
      toastController.error({ title: t`Failed to read logs. Please try again.` });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Open logs in Verdent's internal editor
  const handleOpenLogs = async () => {
    try {
      if (lspInfo?.embedded) {
        setLocalLogs(localLogs === undefined ? await ipcService.lsp.readRecentLogs(100) : undefined);
        return;
      }
      // Check if there's an active project (required for internal editor)
      const activeProject = appController.activeProject;
      if (!activeProject) {
        // Fallback to system file viewer if no project is open
        const logPath = await ipcService.lsp.getLogPath();
        await ipcService.file.openPath(logPath);
        return;
      }

      // Get log file path
      const logPath = await ipcService.lsp.getLogPath();

      // Close settings modal first
      appController.events.emit('settings:close');

      // Open in internal editor
      activeProject.activeSessionLayout.openFileEditorTab(logPath);
    } catch (error) {
      console.error('Failed to open logs:', error);
    }
  };

  const handleAIAnalyzeError = (language: string, errorMessage: string) => {
    if (!aiResolveService.isAvailable) {
      return;
    }

    if (!errorMessage || errorMessage.trim() === '') {
      return;
    }

    try {
      const success = aiResolveService.fillDraft({
        title: `LSP Installation Error: ${language}`,
        message: errorMessage,
        context: `Language Server installation failed for ${language}. Please analyze this error and suggest a solution.`,
        source: 'LspSection',
      });
      if (success) {
        appController.events.emit('settings:close');
      } else {
        toastController.error({ title: t`Failed to fill draft. Please try again.` });
      }
    } catch (error) {
      console.error('[handleAIAnalyzeError] Failed:', error);
      toastController.error({ title: t`Failed to analyze error. Please try again.` });
    }
  };

  const handleToggleLanguage = async (language: string, currentAutoInstall: boolean) => {
    const newAutoInstall = !currentAutoInstall;

    // If filter is not 'all', switch to 'all' to prevent item from disappearing
    if (filter !== 'all') {
      if ((filter === 'enabled' && !newAutoInstall) || (filter === 'disabled' && newAutoInstall)) {
        setFilter('all');
      }
    }

    // Set loading state based on action: installing or uninstalling
    if (newAutoInstall) {
      setInstalling(prev => new Set(prev).add(language));
    } else {
      setUninstalling(prev => new Set(prev).add(language));
    }

    // 乐观更新：立即更新本地状态
    setLspInfo(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        languages: prev.languages.map(lang =>
          lang.language === language ? { ...lang, autoInstall: newAutoInstall } : lang,
        ),
      };
    });

    // 如果是启用 autoInstall，先清除之前的错误状态
    if (newAutoInstall) {
      setErrors(prev => {
        const next = new Map(prev);
        next.delete(language);
        return next;
      });
    }

    let shouldClearLoading = true;

    try {
      const result = await ipcService.lsp.setLanguageAutoInstall(language, newAutoInstall);

      if (!result.success) {
        // 检查是否是 "安装进行中" 的错误
        if (result.error?.includes('already in progress')) {
          // 保持 loading 状态，不回滚，等待安装完成（polling 会检测到完成）
          console.log(
            `[LspSection] ${language} installation already in progress, keeping loading state`,
          );
          shouldClearLoading = false;
          return;
        }

        console.error(`Failed to toggle ${language}:`, result.error);
        setErrors(prev => {
          const next = new Map(prev);
          next.set(language, result.error ?? 'Installation failed');
          return next;
        });
      } else {
        setErrors(prev => {
          const next = new Map(prev);
          next.delete(language);
          return next;
        });
        // 成功后刷新 installed 状态（静默刷新，不显示 loading）
        const projectId = appController.activeProject?.id;
        const info = await ipcService.lsp.getGlobalLspInfo(projectId);
        setLspInfo(info);
      }
    } catch (error) {
      console.error(`Failed to toggle ${language}:`, error);
      // Network/IPC error - rollback since we don't know if setting was saved
      setLspInfo(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          languages: prev.languages.map(lang =>
            lang.language === language ? { ...lang, autoInstall: currentAutoInstall } : lang,
          ),
        };
      });
      setErrors(prev => {
        const next = new Map(prev);
        next.set(language, error instanceof Error ? error.message : 'Unknown error');
        return next;
      });
    } finally {
      if (!shouldClearLoading) {
        return;
      }
      if (newAutoInstall) {
        setInstalling(prev => {
          const next = new Set(prev);
          next.delete(language);
          return next;
        });
      } else {
        setUninstalling(prev => {
          const next = new Set(prev);
          next.delete(language);
          return next;
        });
      }
    }
  };

  if (isLoading) {
    return (
      <div className='flex items-center justify-center py-12'>
        <LspLoadingIcon size={24} className='animate-spin' />
      </div>
    );
  }

  const enabledCount =
    lspInfo?.languages.filter(l => {
      const localError = errors.get(l.language);
      const hasError = !!localError || !!l.lastError;
      return l.autoInstall && l.installed && !hasError;
    }).length ?? 0;
  const totalCount = lspInfo?.languages.length ?? 0;

  const filteredLanguages =
    lspInfo?.languages.filter(lang => {
      const matchesSearch =
        lang.languageName.toLowerCase().includes(search.toLowerCase()) ||
        lang.fileExtensions.some(ext => ext.includes(search.toLowerCase()));

      if (!matchesSearch) return false;

      if (filter === 'enabled') return lang.autoInstall;
      if (filter === 'disabled') return !lang.autoInstall;
      return true;
    }) ?? [];

  return (
    <div className='lsp-settings-section max-w-5xl min-w-0 flex flex-col gap-[10px] h-full relative'>
      {/* Header */}
      <div className='flex flex-col gap-[2px]'>
        <h2 className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
          <Trans>Language servers</Trans>
        </h2>
        {/* Stats Line */}
        <div className='flex flex-wrap items-center gap-2 text-[12px] font-normal leading-[18px] text-black-clear-65-v2'>
          <span>
            <Trans>
              {totalCount} recommended language servers • {enabledCount} enabled
            </Trans>
          </span>
          <Tooltip
            placement='bottom-start'
            offset={8}
            classNames={{
              content: 'text-left px-2 py-1.5',
            }}
            content={
              <div className='flex flex-col gap-2 text-[11px] leading-4'>
                <div className='flex flex-col'>
                  <span className='text-black-clear-45-v2'>
                    <Trans>Config file:</Trans>
                  </span>
                  <span className='text-black-clear-85-v2 break-all'>{lspInfo?.configPath}</span>
                </div>
                <div className='flex flex-col'>
                  <span className='text-black-clear-45-v2'>
                    <Trans>Server binaries:</Trans>
                  </span>
                  <span className='text-black-clear-85-v2 break-all'>{lspInfo?.lspServerPath}</span>
                </div>
                <div className='flex flex-col'>
                  <span className='text-black-clear-45-v2'>
                    <Trans>Log file:</Trans>
                  </span>
                  <span className='text-black-clear-85-v2 break-all'>{lspInfo?.logPath}</span>
                </div>
              </div>
            }
          >
            <span className='inline-flex'>
              <LspInfoIcon
                size={14}
                className='text-black-clear-45-v2 hover:text-black-clear-65-v2 cursor-pointer transition-colors'
              />
            </span>
          </Tooltip>
        </div>
      </div>

      {/* Filters & Actions Bar */}
      <div className='lsp-settings-toolbar mt-2 flex flex-col items-stretch gap-3'>
        {/* Tabs */}
        <CatalogTabs
          tabs={['all', 'enabled', 'disabled'] as const}
          active={filter}
          onChange={setFilter}
          labels={{
            all: t`All`,
            enabled: t`Enabled`,
            disabled: t`Disabled`,
          }}
          className={cn('lsp-settings-tabs self-start', settingsCatalogTabsClassName)}
        />

        {/* Search & Add */}
        <div className='lsp-settings-actions flex w-full min-w-0 items-center gap-2'>
          <Input
            placeholder={t`Search languages`}
            data-testid='lsp-section-search'
            value={search}
            onValueChange={setSearch}
            startContent={<SearchIcon className='w-4 h-4 text-black-clear-45-v2' />}
            className='lsp-settings-search min-w-0 flex-1'
            classNames={settingsSearchInputClassNames}
          />

          {!lspInfo?.embedded && <ButtonV2
            variant='brand'
            size='md'
            className='lsp-settings-add shrink-0 !font-normal [&_*]:!font-normal'
            endContent={<PlusAddIcon size={14} />}
            onPress={handleEditConfig}
          >
            <Trans>Add manually</Trans>
          </ButtonV2>}
        </div>
      </div>

      {lspInfo?.embedded && (
        <div className='text-xs text-black-clear-65-v2'>
          使用内置语言服务分析当前项目的源文件。关闭后停止分析，无需安装外部程序。
        </div>
      )}
      {/* Language Grid */}
      <div
        className='lsp-settings-grid grid grid-cols-1 md:grid-cols-2 gap-2 overflow-y-auto'
        style={{ maxHeight: 'calc((74px + 8px) * 5 - 8px)', marginTop: 4 }}
      >
        {filteredLanguages.length === 0 ? (
          <div
            className='col-span-full flex flex-col items-center justify-center gap-2 h-full'
            style={{ minHeight: 'calc((74px + 8px) * 5 - 8px)' }}
          >
            {search ? (
              <LspSearchIcon size={32} className='text-black-clear-45-v2' />
            ) : (
              <LspSettingIconIcon size={32} className='text-black-clear-45-v2' />
            )}
            <span className='text-xs text-black-clear-55-v2'>
              <Trans>No results</Trans>
            </span>
          </div>
        ) : (
          filteredLanguages.map(lang => {
            const isInstalling = installing.has(lang.language);
            const isUninstalling = uninstalling.has(lang.language);
            const isProcessing = isInstalling || isUninstalling;
            // Check both local errors and backend lastError
            const localError = errors.get(lang.language);
            const hasError = !!localError || !!lang.lastError;
            const errorMessage = localError ?? lang.lastError ?? '';

            return (
              <div
                key={lang.language}
                className={cn(
                  'py-[6px] pr-[22px] pl-[18px] rounded-[12px] border transition-all flex flex-col justify-center group relative overflow-hidden h-[74px]',
                  'border-black-clear-4-v2 bg-background-feed-AI-background-v2',
                )}
              >
                <div className='flex justify-between items-center'>
                  <div className='flex flex-col min-w-0'>
                    <div className='flex items-center gap-2'>
                      <Tooltip
                        content={hasError ? t`Not available` : lang.command}
                        classNames={{
                          content: 'max-w-[400px]',
                        }}
                      >
                        <span
                          className={cn(
                            'text-[14px] font-semibold leading-[22px] truncate cursor-default',
                            'text-black-clear-85-v2',
                          )}
                        >
                          {highlightMatch(lang.languageName, search)}
                        </span>
                      </Tooltip>
                    </div>
                    <Tooltip
                      content={lang.fileExtensions.join(', ')}
                      classNames={{
                        content: 'max-w-[300px] break-words',
                      }}
                    >
                      <span className='text-[12px] leading-[18px] text-black-clear-55-v2 mt-1 line-clamp-1 cursor-default max-w-[219px]'>
                        <Trans>Extensions:</Trans> {lang.fileExtensions.join(', ')}
                      </span>
                    </Tooltip>
                  </div>

                  <div className='flex items-center gap-3'>
                    {/* Installing/Uninstalling indicator with tooltip */}
                    {isProcessing && (
                      <Tooltip content={isInstalling ? t`Setting up…` : t`Uninstalling…`}>
                        <span className='inline-flex cursor-pointer'>
                          <LspLoadingIcon size={18} className='animate-spin' />
                        </span>
                      </Tooltip>
                    )}

                    {/* AI analyze button - show when error exists and autoInstall is enabled */}
                    {hasError && lang.autoInstall && !isProcessing && (
                      <Tooltip
                        content={
                          aiResolveService.isAvailable
                            ? t`Ask AI to analyze this error`
                            : t`Open a local project before asking Verdent to analyze language server configuration or logs.`
                        }
                      >
                        <button
                          onClick={() => handleAIAnalyzeError(lang.language, errorMessage)}
                          disabled={!aiResolveService.isAvailable}
                          className='p-1 hover:bg-black-clear-6-v2 rounded-[3px] transition-all disabled:opacity-50 disabled:cursor-not-allowed'
                         data-testid={`lsp-section-button-${lang.language}`}>
                          <LspAiIcon size={16} />
                        </button>
                      </Tooltip>
                    )}

                    {/* Switch with tooltip for error state */}
                    <Tooltip
                      content={
                        hasError && lang.autoInstall ? t`Setup failed. Analyze with AI` : undefined
                      }
                      isDisabled={!(hasError && lang.autoInstall)}
                    >
                      <Switch
                        size='sm'
                        isSelected={lang.autoInstall}
                        isDisabled={isProcessing}
                        onValueChange={() => handleToggleLanguage(lang.language, lang.autoInstall)}
                        classNames={
                          hasError && lang.autoInstall
                            ? {
                                wrapper: '!bg-status-error-error-v2',
                              }
                            : undefined
                        }
                      />
                    </Tooltip>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {localLogs !== undefined && (
        <pre className='max-h-40 overflow-auto whitespace-pre-wrap text-xs select-text'>{localLogs}</pre>
      )}
      <div className='mt-auto w-full animate-in slide-in-from-bottom-4 duration-300 mb-2'>
        <div className='flex items-center justify-between px-4 py-[10px] rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2 text-black-clear-85-v2'>
          <div className='flex items-start gap-3 min-w-0'>
            <LspInfoIcon
              size={18}
              className='text-black-clear-85-v2 mt-0.5 shrink-0 cursor-pointer'
            />
            <div className='flex flex-col min-w-0'>
              <span className='text-sm font-medium'>
                <Trans>Having issues with LSP?</Trans>
              </span>
              <Tooltip
                content={t`Open a local project before asking Verdent to analyze language server configuration or logs.`}
                isDisabled={aiResolveService.isAvailable}
              >
              <span className='lsp-settings-help-copy text-xs text-black-clear-45-v2 whitespace-nowrap overflow-hidden text-ellipsis'>
                  <Trans>
                    <button
                      onClick={handleOpenLogs}
                      className='text-inherit underline hover:text-black-clear-65-v2 transition-colors'
                     data-testid='lsp-section-button-view-lsp-logs'>
                      View LSP logs
                    </button>{' '}
                    to understand what's going wrong, or{' '}
                    <button
                      onClick={handleAIAnalyze}
                      disabled={isAnalyzing || !aiResolveService.isAvailable}
                      className='text-inherit underline hover:text-black-clear-65-v2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
                     data-testid='lsp-section-button-let-verdent-analyze-them'>
                      let Verdent analyze them
                    </button>{' '}
                    and help fix the issue.
                  </Trans>
                </span>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
