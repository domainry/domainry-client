import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { AddIcon, RefreshCwIcon, RollbackLineIcon, TrashIcon } from '@verdent/design/icons';
import { Button, Input, Select, SelectItem, Switch, Textarea } from '@verdent/design/v2';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { appController } from '../../models/AppController';
import { ipcService } from '../../services/IPCService';
import { JsonFormMode, JsonFormModeToggle } from './JsonFormModeToggle';
import { SettingsCard, SettingsCardDivider, SettingsGroup } from './SettingsComponents';
import type { SettingsPageViewModel } from './SettingsPageViewModel';

type AbParamValue = boolean | string | number;
type AbParams = Record<string, AbParamValue>;

interface RemoteAbParamItem {
  value: AbParamValue;
  desc?: string;
  type?: 'boolean' | 'string' | 'number';
}

type RemoteAbParams = Record<string, RemoteAbParamItem>;

const DISALLOWED_AB_PARAM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isDisallowedAbParamKey(key: string): boolean {
  return DISALLOWED_AB_PARAM_KEYS.has(key);
}

type AbParamValueType = 'string' | 'number' | 'boolean';

interface AbParamRowBase {
  id: string;
  key: string;
  type: AbParamValueType;
  desc?: string;
  isRemote: boolean;
  remoteValue?: AbParamValue;
  isOverridden: boolean;
}

type AbParamRow =
  | (AbParamRowBase & { type: 'string'; value: string })
  | (AbParamRowBase & { type: 'number'; value: string })
  | (AbParamRowBase & { type: 'boolean'; value: boolean });

function stringifyAbParams(value: AbParams | undefined): string {
  return JSON.stringify(value ?? {}, null, 2);
}

function parseAbParamsJson(text: string): { value: AbParams | null; error: string | null } {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { value: {}, error: null };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { value: null, error: 'A/B parameters must be a JSON object (e.g. {}).' };
    }
    for (const key of Object.keys(parsed)) {
      const normalizedKey = key.trim();
      if (isDisallowedAbParamKey(normalizedKey)) {
        return { value: null, error: `Key "${normalizedKey}" is not allowed.` };
      }
    }
    return { value: parsed as AbParams, error: null };
  } catch {
    return { value: null, error: 'Failed to parse JSON. Please check the format.' };
  }
}

function getMergedAbParams(
  remoteAbParams: RemoteAbParams | null,
  localOverrides: AbParams,
): AbParams {
  const merged: AbParams = {};
  if (remoteAbParams) {
    for (const [key, item] of Object.entries(remoteAbParams)) {
      merged[key] = item.value;
    }
  }
  for (const [key, value] of Object.entries(localOverrides)) {
    merged[key] = value;
  }
  return merged;
}

function rowsFromData(
  remoteAbParams: RemoteAbParams | null,
  localOverrides: AbParams,
): AbParamRow[] {
  const rows: AbParamRow[] = [];
  const processedKeys = new Set<string>();

  if (remoteAbParams) {
    const remoteKeys = Object.keys(remoteAbParams).sort((a, b) => a.localeCompare(b));
    for (const key of remoteKeys) {
      const remoteMeta = remoteAbParams[key];
      const remoteValue = remoteMeta.value;
      const hasLocalOverride = key in localOverrides;
      const effectiveValue = hasLocalOverride ? localOverrides[key] : remoteValue;
      const id = crypto.randomUUID();
      const desc = remoteMeta.desc;
      const type: AbParamValueType =
        typeof effectiveValue === 'boolean'
          ? 'boolean'
          : typeof effectiveValue === 'number'
            ? 'number'
            : 'string';

      if (type === 'boolean') {
        rows.push({
          id,
          key,
          type: 'boolean',
          value: effectiveValue as boolean,
          desc,
          isRemote: true,
          remoteValue,
          isOverridden: hasLocalOverride,
        });
      } else if (type === 'number') {
        rows.push({
          id,
          key,
          type: 'number',
          value: String(effectiveValue),
          desc,
          isRemote: true,
          remoteValue,
          isOverridden: hasLocalOverride,
        });
      } else {
        rows.push({
          id,
          key,
          type: 'string',
          value: String(effectiveValue),
          desc,
          isRemote: true,
          remoteValue,
          isOverridden: hasLocalOverride,
        });
      }
      processedKeys.add(key);
    }
  }

  const localOnlyKeys = Object.keys(localOverrides)
    .filter(k => !processedKeys.has(k))
    .sort((a, b) => a.localeCompare(b));

  for (const key of localOnlyKeys) {
    const v = localOverrides[key];
    const id = crypto.randomUUID();
    if (typeof v === 'boolean') {
      rows.push({
        id,
        key,
        type: 'boolean',
        value: v,
        isRemote: false,
        isOverridden: false,
      });
    } else if (typeof v === 'number') {
      rows.push({
        id,
        key,
        type: 'number',
        value: String(v),
        isRemote: false,
        isOverridden: false,
      });
    } else {
      rows.push({
        id,
        key,
        type: 'string',
        value: String(v),
        isRemote: false,
        isOverridden: false,
      });
    }
  }

  return rows;
}

function coerceRowType(row: AbParamRow, type: AbParamValueType): AbParamRow {
  if (type === row.type) return row;
  const base = {
    id: row.id,
    key: row.key,
    type,
    desc: row.desc,
    isRemote: row.isRemote,
    remoteValue: row.remoteValue,
    isOverridden: row.isOverridden,
  };

  if (type === 'string') return { ...base, type: 'string', value: '' };
  if (type === 'number') return { ...base, type: 'number', value: '0' };
  return { ...base, type: 'boolean', value: false };
}

type AbParamRowErrors = Record<string, { key?: string; value?: string }>;

function validateRows(rows: AbParamRow[]): AbParamRowErrors {
  const errors: AbParamRowErrors = {};
  const normalizedKeys = rows.map(r => r.key.trim()).filter(k => k.length > 0);
  const counts = new Map<string, number>();
  for (const k of normalizedKeys) {
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  for (const row of rows) {
    const trimmedKey = row.key.trim();
    if (trimmedKey.length === 0) {
      errors[row.id] = { ...(errors[row.id] ?? {}), key: 'Key is required' };
    } else if (isDisallowedAbParamKey(trimmedKey)) {
      errors[row.id] = { ...(errors[row.id] ?? {}), key: `Key "${trimmedKey}" is not allowed` };
    } else if ((counts.get(trimmedKey) ?? 0) > 1) {
      errors[row.id] = { ...(errors[row.id] ?? {}), key: 'Duplicate key' };
    }

    if (row.type === 'number') {
      const trimmed = row.value.trim();
      if (trimmed.length === 0) {
        errors[row.id] = { ...(errors[row.id] ?? {}), value: 'Number is required' };
      } else {
        const n = Number(trimmed);
        if (!Number.isFinite(n)) {
          errors[row.id] = { ...(errors[row.id] ?? {}), value: 'Number is invalid' };
        }
      }
    }
  }

  return errors;
}

function getRowValue(row: AbParamRow): AbParamValue {
  if (row.type === 'string') return row.value;
  if (row.type === 'number') return Number(row.value.trim());
  return row.value;
}

function computeLocalOverrides(
  rows: AbParamRow[],
  remoteAbParams: RemoteAbParams | null,
): AbParams {
  const overrides: AbParams = {};

  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;

    const currentValue = getRowValue(row);

    if (row.isRemote && remoteAbParams) {
      const remoteItem = remoteAbParams[key];
      if (remoteItem && remoteItem.value !== currentValue) {
        overrides[key] = currentValue;
      }
    } else if (!row.isRemote) {
      overrides[key] = currentValue;
    }
  }

  return overrides;
}

function buildMergedAbParamsFromRows(rows: AbParamRow[]): {
  value: AbParams | null;
  errors: string[];
} {
  const rowErrors = validateRows(rows);
  const allErrors: string[] = [];
  for (const rowId of Object.keys(rowErrors)) {
    const e = rowErrors[rowId];
    if (e.key) allErrors.push(e.key);
    if (e.value) allErrors.push(e.value);
  }

  if (allErrors.length > 0) {
    return { value: null, errors: allErrors };
  }

  const result = Object.create(null) as AbParams;
  for (const row of rows) {
    const key = row.key.trim();
    result[key] = getRowValue(row);
  }

  return { value: result, errors: [] };
}

interface AbParamsSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const AbParamsSection = observer(({ settingsPageVM }: AbParamsSectionProps) => {
  useLingui();

  const storedAbParamsKey = stringifyAbParams(appController.settings?.ab_params as AbParams);
  const storedAbParams = useMemo(
    () => JSON.parse(storedAbParamsKey) as AbParams,
    [storedAbParamsKey],
  );

  const [configPath, setConfigPath] = useState<string>('~/.verdent/config.json');
  const [mode, setMode] = useState<JsonFormMode>('form');
  const [remoteAbParams, setRemoteAbParams] = useState<RemoteAbParams | null>(null);
  const [localOverrides, setLocalOverrides] = useState<AbParams>(() => storedAbParams);
  const [rows, setRows] = useState<AbParamRow[]>([]);
  const [rowErrors, setRowErrors] = useState<AbParamRowErrors>({});
  const [jsonDraft, setJsonDraft] = useState<string>('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isUserEditing, setIsUserEditing] = useState(false);

  const saveOverrides = useCallback(
    async (overrides: AbParams) => {
      setSaving(true);
      try {
        await appController.updateSettings({ ab_params: overrides });
      } catch {
        settingsPageVM.showErrorToast('Failed to save A/B parameters');
      } finally {
        setSaving(false);
      }
    },
    [settingsPageVM],
  );

  const debouncedSave = useMemo(
    () => debounce((overrides: AbParams) => saveOverrides(overrides), 500),
    [saveOverrides],
  );

  useEffect(() => {
    return () => {
      debouncedSave.flush();
    };
  }, [debouncedSave]);

  useEffect(() => {
    ipcService.file
      .getVerdentFilePath('config.json')
      .then(path => setConfigPath(path))
      .catch(() => {});

    Promise.all([
      ipcService.appConfig.getRemoteAbParamsWithMeta(),
      ipcService.appConfig.getUserAbParamsOverrides(),
    ])
      .then(([meta, overrides]) => {
        setRemoteAbParams(meta as RemoteAbParams | null);
        setLocalOverrides(overrides as AbParams);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isUserEditing) {
      setIsUserEditing(false);
      return;
    }
    const newRows = rowsFromData(remoteAbParams, localOverrides);
    setRows(newRows);
    setRowErrors({});
    const merged = getMergedAbParams(remoteAbParams, localOverrides);
    setJsonDraft(stringifyAbParams(merged));
    setJsonError(null);
  }, [remoteAbParams, localOverrides]);

  const handleRefresh = async () => {
    debouncedSave.cancel();
    setRefreshing(true);
    try {
      const updatedSettings = await ipcService.appConfig.refreshRemoteConfig();
      appController.settings = updatedSettings;
      const [meta, overrides] = await Promise.all([
        ipcService.appConfig.getRemoteAbParamsWithMeta(),
        ipcService.appConfig.getUserAbParamsOverrides(),
      ]);
      setRemoteAbParams(meta as RemoteAbParams | null);
      setLocalOverrides(overrides as AbParams);
      settingsPageVM.showSuccessToast('Remote config refreshed');
    } catch {
      settingsPageVM.showErrorToast('Failed to refresh remote config');
    } finally {
      setRefreshing(false);
    }
  };

  const switchMode = (nextMode: JsonFormMode) => {
    if (nextMode === mode) return;

    if (mode === 'json' && jsonError) {
      settingsPageVM.showErrorToast('Fix JSON errors before switching modes');
      return;
    }

    const hasFormErrors = Object.keys(rowErrors).length > 0;
    if (mode === 'form' && hasFormErrors) {
      settingsPageVM.showErrorToast('Fix form errors before switching modes');
      return;
    }

    setMode(nextMode);
  };

  const handleJsonChange = (value: string) => {
    setJsonDraft(value);

    const parsed = parseAbParamsJson(value);
    if (!parsed.value) {
      setJsonError(parsed.error ?? 'Invalid JSON');
      return;
    }

    setJsonError(null);

    const newOverrides: AbParams = {};
    for (const [key, val] of Object.entries(parsed.value)) {
      if (remoteAbParams && key in remoteAbParams) {
        if (remoteAbParams[key].value !== val) {
          newOverrides[key] = val;
        }
      } else {
        newOverrides[key] = val;
      }
    }

    setIsUserEditing(true);
    setLocalOverrides(newOverrides);
    const newRows = rowsFromData(remoteAbParams, newOverrides);
    setRows(newRows);
    setRowErrors({});
    debouncedSave(newOverrides);
  };

  const handleRowChange = (rowId: string, updater: (row: AbParamRow) => AbParamRow) => {
    setRows(prev => {
      const next = prev.map(r => {
        if (r.id !== rowId) return r;
        const updated = updater(r);
        if (updated.isRemote && updated.remoteValue !== undefined) {
          const currentVal = getRowValue(updated);
          updated.isOverridden = currentVal !== updated.remoteValue;
        }
        return updated;
      });

      const nextErrors = validateRows(next);
      setRowErrors(nextErrors);

      if (Object.keys(nextErrors).length === 0) {
        const newOverrides = computeLocalOverrides(next, remoteAbParams);
        setIsUserEditing(true);
        setLocalOverrides(newOverrides);
        const merged = buildMergedAbParamsFromRows(next);
        if (merged.value) {
          setJsonDraft(stringifyAbParams(merged.value));
          setJsonError(null);
        }
        debouncedSave(newOverrides);
      }
      return next;
    });
  };

  const handleRevertRow = (rowId: string) => {
    setRows(prev => {
      const next = prev.map(r => {
        if (r.id !== rowId || !r.isRemote || r.remoteValue === undefined) return r;
        const remoteVal = r.remoteValue;
        if (typeof remoteVal === 'boolean') {
          return { ...r, type: 'boolean' as const, value: remoteVal, isOverridden: false };
        } else if (typeof remoteVal === 'number') {
          return { ...r, type: 'number' as const, value: String(remoteVal), isOverridden: false };
        } else {
          return { ...r, type: 'string' as const, value: String(remoteVal), isOverridden: false };
        }
      });

      const nextErrors = validateRows(next);
      setRowErrors(nextErrors);

      if (Object.keys(nextErrors).length === 0) {
        const newOverrides = computeLocalOverrides(next, remoteAbParams);
        setIsUserEditing(true);
        setLocalOverrides(newOverrides);
        const merged = buildMergedAbParamsFromRows(next);
        if (merged.value) {
          setJsonDraft(stringifyAbParams(merged.value));
          setJsonError(null);
        }
        void saveOverrides(newOverrides);
      }
      return next;
    });
  };

  const handleAddRow = () => {
    const newRow: AbParamRow = {
      id: crypto.randomUUID(),
      key: '',
      type: 'boolean',
      value: false,
      isRemote: false,
      isOverridden: false,
    };
    setRows(prev => {
      const next = [...prev, newRow];
      setRowErrors(validateRows(next));
      return next;
    });
  };

  const handleRemoveRow = (rowId: string) => {
    setRows(prev => {
      const next = prev.filter(r => r.id !== rowId);
      const nextErrors = validateRows(next);
      setRowErrors(nextErrors);

      if (Object.keys(nextErrors).length === 0) {
        const newOverrides = computeLocalOverrides(next, remoteAbParams);
        setIsUserEditing(true);
        setLocalOverrides(newOverrides);
        const merged = buildMergedAbParamsFromRows(next);
        if (merged.value) {
          setJsonDraft(stringifyAbParams(merged.value));
          setJsonError(null);
        }
        void saveOverrides(newOverrides);
      }

      return next;
    });
  };

  const textareaClassNames = {
    input:
      'w-full font-mono bg-transparent !outline-solid text-black-clear-85-v2 placeholder:text-black-clear-25-v2 focus-visible:outline-solid outline-transparent data-[has-start-content=true]:ps-1.5 data-[has-end-content=true]:pe-1.5 data-[type=color]:rounded-none file:cursor-pointer file:bg-transparent file:border-0 autofill:bg-transparent bg-clip-text resize-none data-[hide-scroll=true]:scrollbar-hide transition-height !duration-100 motion-reduce:transition-none focus:outline-none text-[13px] pe-0',
    inputWrapper: '!h-auto gap-3 px-3 py-2 !rounded-[6px]',
  };

  const compactInputWrapper = 'h-7 min-h-7 gap-2 px-2 !rounded-[4px]';

  const compactSelectTrigger = 'h-7 min-h-7 gap-2 px-2 !rounded-[4px]';

  return (
    <SettingsGroup
      title={
        <>
          A/B <Trans>Configuration</Trans>
        </>
      }
    >
      <SettingsCard className='gap-3'>
        <div className='break-all text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
          <Trans>Config file:</Trans> <span className='font-mono'>{configPath}</span>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2'>
          <JsonFormModeToggle mode={mode} onChange={switchMode} />
          <div className='flex items-center gap-2'>
            <Button
              size={36}
              variant='outline'
              onPress={handleRefresh}
              isLoading={refreshing}
              isDisabled={saving}
            >
              <RefreshCwIcon />
              <Trans>Refresh</Trans>
            </Button>
          </div>
        </div>

        <SettingsCardDivider />

        {mode === 'json' ? (
          <Textarea
            value={jsonDraft}
            onValueChange={handleJsonChange}
            minRows={8}
            maxRows={16}
            classNames={textareaClassNames}
            isInvalid={Boolean(jsonError)}
            errorMessage={jsonError ?? undefined}
            isDisabled={saving || refreshing}
          />
        ) : (
          <div className='space-y-3'>
            {rows.length === 0 ? (
              <div className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                <Trans>No config yet</Trans>
              </div>
            ) : (
              <div className='space-y-2'>
                {rows.map(row => {
                  const e = rowErrors[row.id] ?? {};
                  return (
                    <div
                      key={row.id}
                      className={`p-2 rounded-[4px] border bg-white/60 dark:bg-clear-50 ${
                        row.isOverridden
                          ? 'border-warning-300 dark:border-warning-500'
                          : 'border-clear-100'
                      }`}
                    >
                    <div className='flex items-center justify-between mb-1'>
                      {row.desc && (
                        <div className='text-[13px] text-foreground-500 px-1 flex-1'>
                          {row.desc}
                        </div>
                      )}
                      {row.isOverridden && (
                        <div className='text-[10px] text-warning-600 dark:text-warning-400 font-medium px-1'>
                          overridden
                        </div>
                      )}
                    </div>
                    <div className='flex items-start gap-2'>
                      <div className='flex-1 grid grid-cols-12 gap-2'>
                        <div className='col-span-4'>
                          <Input
                            placeholder='key'
                            value={row.key}
                            onValueChange={value =>
                              handleRowChange(row.id, r => ({ ...r, key: value }))
                            }
                            isInvalid={Boolean(e.key)}
                            errorMessage={e.key}
                            isReadOnly={row.isRemote}
                            classNames={{
                              input:
                                'w-full font-normal bg-transparent focus:outline-none text-[13px]',
                              inputWrapper: compactInputWrapper,
                            }}
                          />
                        </div>

                        <div className='col-span-3'>
                          <Select
                            selectedKeys={[row.type]}
                            onSelectionChange={keys => {
                              const selected = Array.from(keys)[0] as AbParamValueType | undefined;
                              if (!selected) return;

                              handleRowChange(row.id, r => coerceRowType(r, selected));
                            }}
                            aria-label='Value type'
                            isDisabled={row.isRemote}
                            classNames={{
                              trigger: compactSelectTrigger,
                              value:
                                'font-normal w-full text-start truncate text-black-clear-85-v2 text-[13px]',
                            }}
                          >
                            <SelectItem key='string'>string</SelectItem>
                            <SelectItem key='number'>number</SelectItem>
                            <SelectItem key='boolean'>boolean</SelectItem>
                          </Select>
                        </div>

                        <div className='col-span-5'>
                          {row.type === 'string' && (
                            <Input
                              placeholder='value'
                              value={row.value}
                              onValueChange={value =>
                                handleRowChange(row.id, r => ({ ...r, type: 'string', value }))
                              }
                              classNames={{
                                input:
                                  'w-full font-normal bg-transparent focus:outline-none text-[13px]',
                                inputWrapper: compactInputWrapper,
                              }}
                            />
                          )}

                          {row.type === 'number' && (
                            <Input
                              placeholder='0'
                              value={row.value}
                              onValueChange={value =>
                                handleRowChange(row.id, r => ({ ...r, type: 'number', value }))
                              }
                              isInvalid={Boolean(e.value)}
                              errorMessage={e.value}
                              classNames={{
                                input:
                                  'w-full font-normal bg-transparent focus:outline-none text-[13px]',
                                inputWrapper: compactInputWrapper,
                              }}
                            />
                          )}

                          {row.type === 'boolean' && (
                            <div
                              className={`h-7 min-h-7 flex items-center justify-end px-2 rounded-[4px] border bg-white/80 dark:bg-clear-50 ${
                                row.value ? 'border-success-400' : 'border-clear-100'
                              }`}
                            >
                              <div className='text-[12px] text-foreground-500 mr-2 font-mono'>
                                {row.value ? 'true' : 'false'}
                              </div>
                              <Switch
                                size='sm'
                                isSelected={row.value}
                                onValueChange={value =>
                                  handleRowChange(row.id, r => ({ ...r, type: 'boolean', value }))
                                }
                                aria-label='Boolean value'
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {row.isRemote && row.isOverridden && (
                        <Button
                          size={32}
                          variant='ghost'
                          className='!w-8 !min-w-8 !px-0'
                          onPress={() => handleRevertRow(row.id)}
                          isDisabled={saving || refreshing}
                          aria-label='Revert to remote value'
                        >
                          <RollbackLineIcon />
                        </Button>
                      )}
                      {row.isRemote && !row.isOverridden && <div className='w-8' />}
                      {!row.isRemote && (
                        <Button
                          size={32}
                          variant='ghost'
                          className='!w-8 !min-w-8 !px-0'
                          onPress={() => handleRemoveRow(row.id)}
                          isDisabled={saving || refreshing}
                          aria-label='Remove parameter'
                        >
                          <TrashIcon />
                        </Button>
                      )}
                    </div>
                    </div>
                  );
                })}
              </div>
            )}

            <Button
              size={36}
              variant='outline'
              className='w-fit'
              onPress={handleAddRow}
              isDisabled={saving || refreshing}
            >
              <AddIcon />
              <Trans>Add</Trans>
            </Button>
          </div>
        )}
      </SettingsCard>
    </SettingsGroup>
  );
});
