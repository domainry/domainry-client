import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Card, CardBody } from '@verdent/design';
import {
  AgentIcon,
  CircleCloseIcon,
  CopyAIcon,
  DeleteIcon,
  EditPlanWindowIcon,
  PlusAddIcon,
  TrashIcon,
  WarnFillingIcon,
} from '@verdent/design/icons';
import {
  Avatar,
  Button,
  cn,
  IconButton,
  Input,
  SelectItem,
  Switch,
  Textarea,
  Tooltip,
} from '@verdent/design/v2';
import { AgentModel, SubagentData } from '@verdent/main/types';
import { useCreation } from 'ahooks';
import { makeAutoObservable, observable, runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { type Key, useEffect, useRef, useState } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import { ipcEvent, ipcService } from '../../services/IPCService';
import { getByokProviderLabel } from '../../utils/byokProviderLabel';
import { getModelIcon, getModelIconByModelId } from '../../utils/modelIconMapping';
import {
  findPreferredModelByKey,
  getDisplayAgentModels,
  getMergedAgentModels,
} from '../../utils/modelLookup';
import { BuiltinSubagentBadge } from '../Subagent';
import { ConfirmDialog } from './ConfirmDialog';
import { logSubagentAction, logSubagentCreate, logSubagentDisplay } from './logSubagent';
import { SettingsDetailHeader } from './SettingsComponents';
import { SettingsModelSelect } from './SettingsModelSelect';
import { SettingsPageViewModel } from './SettingsPageViewModel';
import {
  BUILTIN_MULTI_MODEL_AGENT_TYPES,
  MULTI_MODEL_MAX,
  MULTI_MODEL_MIN,
  normalizeSubagentMultiModelValue,
} from './subagentModelUtils';

interface SubagentModelSelectorProps {
  value: string | undefined;
  onChange: (value: string) => void;
  isDisabled?: boolean;
  showFollowAgentModel?: boolean;
  onSelectFollowAgentModel?: () => void;
}

const compareModelsWithEcoFirst = (
  a: { key: string; isCustom?: boolean },
  b: { key: string; isCustom?: boolean },
) => {
  const aIsEco = 'isEcoModel' in a && a.isEcoModel === true;
  const bIsEco = 'isEcoModel' in b && b.isEcoModel === true;
  if (aIsEco && !bIsEco) return -1;
  if (!aIsEco && bIsEco) return 1;
  if (a.isCustom && !b.isCustom) return -1;
  if (!a.isCustom && b.isCustom) return 1;
  return 0;
};

const getMergedSubagentModels = () =>
  getMergedAgentModels(appController.agentModels || [], appController.settings?.agentModels ?? []);

const getVisibleSubagentModels = (
  allModels: AgentModel[],
  byokEnabled: boolean,
  ecoAccessEnabled: boolean,
  ecoModeEnabled: boolean,
) => {
  return getDisplayAgentModels(allModels, ecoModeEnabled)
    .filter(model => model.enabled !== false)
    .filter(model => !model.isCustom || byokEnabled)
    .filter(model => {

      return model.isEcoModel !== true;
    })
    .sort(compareModelsWithEcoFirst);
};

const getStandardSubagentModels = (allModels: AgentModel[], byokEnabled: boolean) => {
  return getDisplayAgentModels(allModels, false)
    .filter(model => model.enabled !== false)
    .filter(model => !model.isCustom || byokEnabled)
    .filter(model => model.isEcoModel !== true)
    .sort(compareModelsWithEcoFirst);
};

const RestrictedModelTooltipContent = () => (
  <div className='max-w-[220px] p-1 text-[11px] leading-4 text-black-clear-65-v2'>
    <Trans>Available for subscribed users.</Trans>
  </div>
);

const FOLLOW_AGENT_MODEL_KEY = '__follow-agent-model__';

const SubagentModelBadges = ({ model }: { model: AgentModel }) => {
  const providerLabel = model.isCustom
    ? (getByokProviderLabel(model.providerType) ?? 'Custom')
    : undefined;

  return (
    <>
      {model.isEcoModel === true && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-1 text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
          <Trans>Eco</Trans>
        </span>
      )}
      {model.isLimitFree === true && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-1 text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
          <Trans>Free</Trans>
        </span>
      )}
      {providerLabel && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-1 text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
          {providerLabel}
        </span>
      )}
    </>
  );
};

const SubagentModelOptionContent = ({ model }: { model: AgentModel }) => {
  const ModelIcon = model.isCustom
    ? getModelIconByModelId(model.key, model.icon)
    : getModelIcon(model.icon);

  return (
    <div className='flex min-w-0 items-center gap-2'>
      <ModelIcon className='h-4 w-4 shrink-0' />
      <span className='truncate'>{model.label}</span>
      <SubagentModelBadges model={model} />
      {model.isCustom && model.status === 'invalid' && (
        <WarnFillingIcon className='h-4 w-4 shrink-0 text-[#e5484d]' />
      )}
    </div>
  );
};

const SubagentModelSelector = observer(
  ({
    value,
    onChange,
    isDisabled = false,
    showFollowAgentModel = false,
    onSelectFollowAgentModel,
  }: SubagentModelSelectorProps) => {
    const allModels = getMergedSubagentModels();
    const byokEnabled = appController.user.canUseByok;
    const ecoAccessEnabled = false;
    const ecoModeEnabled = false;
    const enabledModels = getVisibleSubagentModels(
      allModels,
      byokEnabled,
      ecoAccessEnabled,
      ecoModeEnabled,
    );
    const standardModels = getStandardSubagentModels(allModels, byokEnabled);
    const isFollowingAgentModel = showFollowAgentModel && !value;
    const selectedModel = value
      ? findPreferredModelByKey(allModels, value, ecoModeEnabled)
      : undefined;
    const selectedKey = isFollowingAgentModel ? FOLLOW_AGENT_MODEL_KEY : value;
    const disabledKeys = enabledModels
      .filter(
        model =>
          (model.isCustom && model.status === 'invalid') ||
          false,
      )
      .map(model => model.key);

    if (enabledModels.length === 0) return null;

    const handleSelectionChange = (keys: 'all' | Set<Key>) => {
      if (keys === 'all') return;
      const nextKey = Array.from(keys)[0] as string | undefined;
      if (!nextKey) return;
      if (nextKey === FOLLOW_AGENT_MODEL_KEY) {
        onSelectFollowAgentModel?.();
        return;
      }

      const model = enabledModels.find(item => item.key === nextKey);
      if (!model) return;
      if (
        (model.isCustom && model.status === 'invalid') ||
        false
      ) {
        return;
      }
      onChange(nextKey);
    };

    return (
      <SettingsModelSelect
        aria-label={t`Select model`}
        triggerTestId='subagent-section-button-t-select-model'
        isDisabled={isDisabled}
        selectedKeys={selectedKey ? new Set([selectedKey]) : new Set()}
        disabledKeys={disabledKeys}
        onSelectionChange={handleSelectionChange}
        onOpenChange={open => {
          if (open) appController.refreshAgentModelsForSelector();
        }}
        renderValue={() =>
          isFollowingAgentModel ? (
            <div className='flex min-w-0 items-center gap-2'>
              <AgentIcon className='h-4 w-4 shrink-0' />
              <span className='truncate'>
                <Trans>Follow Agent model</Trans>
              </span>
            </div>
          ) : selectedModel ? (
            <SubagentModelOptionContent model={selectedModel} />
          ) : null
        }
        fixedTopContent
        listboxProps={{
        }}
      >
        {[
          ...(showFollowAgentModel
            ? [
                <SelectItem key={FOLLOW_AGENT_MODEL_KEY} textValue={t`Follow Agent model`}>
                  <div className='flex items-center gap-2'>
                    <AgentIcon className='h-4 w-4 shrink-0' />
                    <Trans>Follow Agent model</Trans>
                  </div>
                </SelectItem>,
              ]
            : []),
          ...enabledModels.map(model => {
            const isRestricted = false;
            return (
              <SelectItem
                key={model.key}
                textValue={model.label}
                className={cn(
                  isRestricted && 'opacity-40',
                  model.isCustom && model.status === 'invalid' && 'opacity-40',
                )}
              >
                <SubagentModelOptionContent model={model} />
              </SelectItem>
            );
          }),
        ]}
      </SettingsModelSelect>
    );
  },
);

interface SubagentMultiModelSelectorProps {
  value: string | undefined;
  onChange: (value: string) => void;
  isDisabled?: boolean;
}

const SubagentMultiModelSelector = observer(
  ({ value, onChange, isDisabled = false }: SubagentMultiModelSelectorProps) => {
    useLingui();

    const allModels = getMergedSubagentModels();
    const byokEnabled = appController.user.canUseByok;
    const ecoAccessEnabled = false;
    const ecoModeEnabled = false;
    const enabledModels = getVisibleSubagentModels(
      allModels,
      byokEnabled,
      ecoAccessEnabled,
      ecoModeEnabled,
    );
    const standardModels = getStandardSubagentModels(allModels, byokEnabled);
    const selectedKeys = (value || '').split(',').filter(Boolean);
    const isAtMax = selectedKeys.length >= MULTI_MODEL_MAX;

    if (enabledModels.length === 0) return null;

    const handleSelectionChange = (keys: 'all' | Set<Key>) => {
      if (keys === 'all') return;
      const requestedKeys = Array.from(keys, String);
      const addedKey = requestedKeys.find(key => !selectedKeys.includes(key));
      const removedKey = selectedKeys.find(key => !requestedKeys.includes(key));

      if (addedKey) {
        const model = enabledModels.find(item => item.key === addedKey);
        if (!model) return;
        if (
          selectedKeys.length >= MULTI_MODEL_MAX ||
          (model.isCustom && model.status === 'invalid') ||
          false
        ) {
          return;
        }
        onChange([...selectedKeys, addedKey].join(','));
        return;
      }

      if (removedKey && selectedKeys.length > MULTI_MODEL_MIN) {
        onChange(selectedKeys.filter(key => key !== removedKey).join(','));
      }
    };

    const disabledKeys = enabledModels
      .filter(model => {
        const isSelected = selectedKeys.includes(model.key);
        return (
          (model.isCustom && model.status === 'invalid') ||
          (isAtMax && !isSelected) ||
          false
        );
      })
      .map(model => model.key);

    return (
      <SettingsModelSelect
        aria-label={t`Select models`}
        triggerTestId='subagent-section-button-t-select-models'
        selectionMode='multiple'
        multiline
        isDisabled={isDisabled}
        selectedKeys={new Set(selectedKeys)}
        disabledKeys={disabledKeys}
        onSelectionChange={handleSelectionChange}
        onOpenChange={open => {
          if (open) appController.refreshAgentModelsForSelector();
        }}
        renderValue={() => (
          <div className='flex min-w-0 flex-1 flex-wrap items-center gap-1'>
            {selectedKeys.map(key => {
              const model = enabledModels.find(item => item.key === key);
              if (!model) return null;
              const canRemove =
                selectedKeys.length > MULTI_MODEL_MIN &&
                !false;
              return (
                <div
                  key={key}
                  className={cn(
                    'flex h-6 min-w-0 items-center gap-1 rounded-[6px] border-[0.5px] border-black-clear-8-v2 px-1.5 text-xs text-black-clear-85-v2',
                    model.isCustom && model.status === 'invalid' && 'opacity-50',
                  )}
                >
                  <SubagentModelOptionContent model={model} />
                  {canRemove && (
                    <button
                      type='button'
                      aria-label={t`Remove ${model.label}`}
                      className='ml-0.5 shrink-0 text-black-clear-35-v2 hover:text-black-clear-85-v2'
                      onClick={event => {
                        event.stopPropagation();
                        onChange(selectedKeys.filter(item => item !== key).join(','));
                      }}
                    >
                      <CircleCloseIcon size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        fixedTopContent
        listboxProps={{
        }}
      >
        {enabledModels.map(model => {
          const isRestricted = false;
          return (
            <SelectItem
              key={model.key}
              textValue={model.label}
              className={cn(
                isRestricted && 'opacity-40',
                model.isCustom && model.status === 'invalid' && 'opacity-40',
              )}
            >
              <SubagentModelOptionContent model={model} />
            </SelectItem>
          );
        })}
      </SettingsModelSelect>
    );
  },
);

/** Colored-background token palette, cycled across the installed subagent list. */
const SUBAGENT_AVATAR_COLORS = [
  'var(--color-colored-background-green1-v2)',
  'var(--color-colored-background-green2-v2)',
  'var(--color-colored-background-blue1-v2)',
  'var(--color-colored-background-blue2-v2)',
  'var(--color-colored-background-purple1-v2)',
  'var(--color-colored-background-purple2-v2)',
  'var(--color-colored-background-red1-v2)',
  'var(--color-colored-background-yellow1-v2)',
  'var(--color-colored-background-yellow2-v2)',
  'var(--color-colored-background-gray1-v2)',
];

interface SubagentCardProps {
  agent: SubagentData;
  avatarColor?: string;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggle: (enabled: boolean) => void;
}

const SubagentCard = observer(
  ({ agent, avatarColor, onEdit, onDuplicate, onDelete, onToggle }: SubagentCardProps) => {
    const [isHovered, setIsHovered] = useState(false);
    const enabled = !agent.disabled;

    const allModels = appController.agentModels || [];
    const isModelRetired =
      !agent.isInner && Boolean(agent.model) && !allModels.some(m => m.key === agent.model);

    // Check if the current model is a BYOK model with invalid status
    const currentModel = allModels.find(m => m.key === agent.model);
    const isByokInvalid = currentModel?.isCustom && currentModel?.status === 'invalid';
    const hasModelIssue = isModelRetired || isByokInvalid;

    const isReviewer = agent.isInner && agent.name === 'Reviewer';

    const handleEdit = () => {
      logSubagentAction('edit', agent);
      if (isReviewer) {
        appController.openSettings('reviewer');
        return;
      }
      onEdit();
    };

    const handleDuplicate = () => {
      logSubagentAction('copy', agent);
      onDuplicate();
    };

    const handleDelete = () => {
      logSubagentAction('delete', agent);
      onDelete();
    };

    const handleToggle = (newEnabled: boolean) => {
      logSubagentAction('switch', agent);
      onToggle(newEnabled);
    };

    return (
      <div className={cn(hasModelIssue && 'opacity-50')}>
        <div className='p-3'>
          <div
            className='flex flex-row items-center justify-between'
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <div className='flex items-center gap-3'>
              {/* Icon with custom color */}
              <Avatar
                name={agent.name}
                color={avatarColor ?? agent.color}
                size={32}
                radius={8}
                fallback={
                  <span
                    className='text-[14px] font-extrabold leading-[18px] text-white-clear-100-v2'
                    style={{ fontFamily: '"JetBrains Mono"' }}
                  >
                    {agent.name.charAt(0).toUpperCase()}
                  </span>
                }
              />

              {/* Title and description */}
              <div className='flex flex-col gap-1'>
                <div className='flex items-center gap-2'>
                  <div className='font-semibold text-sm'>{agent.name}</div>
                  {agent.isInner && <BuiltinSubagentBadge />}
                  {hasModelIssue && (
                    <>
                      <WarnFillingIcon className='w-4 h-4 text-[#e5484d]' />
                      <span className='text-xs text-[#e5484d]'>
                        <Trans>
                          This Subagent has an unavailable model configuration. Open Edit, choose an
                          available model, and save.
                        </Trans>
                      </span>
                    </>
                  )}
                </div>
                {agent.description && (
                  <div className='text-xs text-clear-600 line-clamp-2'>{agent.description}</div>
                )}
              </div>
            </div>

            {/* Right side controls */}
            <div className='flex items-center gap-2'>
              {/* Edit button */}
              <IconButton
                icon={<EditPlanWindowIcon />}
                size={24}
                tooltip={t`Edit`}
                className={cn(
                  'text-black-clear-65-v2',
                  isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none',
                )}
                onPress={handleEdit}
              />

              {/* Duplicate button */}
              {!agent.isInner && (
                <IconButton
                  icon={<CopyAIcon />}
                  size={24}
                  tooltip={t`Duplicate`}
                  className={cn(
                    'text-black-clear-65-v2',
                    isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none',
                  )}
                  onPress={handleDuplicate}
                />
              )}

              {/* Delete button */}
              {!agent.isInner && (
                <IconButton
                  icon={<TrashIcon />}
                  size={24}
                  tooltip={t`Delete`}
                  className={cn(
                    'text-black-clear-65-v2',
                    isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none',
                  )}
                  onPress={handleDelete}
                />
              )}

              {/* Switch */}
              <Tooltip
                isDisabled={!hasModelIssue}
                content={
                  hasModelIssue
                    ? isModelRetired
                      ? t`This subagent uses a retired model`
                      : t`This subagent's model configuration is invalid`
                    : undefined
                }
              >
                <div>
                  <Switch
                    size='sm'
                    isSelected={hasModelIssue ? false : enabled}
                    isDisabled={hasModelIssue}
                    onValueChange={handleToggle}
                  />
                </div>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

class SubagentSectionVM {
  subagents: SubagentData[] = [];
  loading = false;
  deleteLoading = false;
  deleteTarget: SubagentData | null = null;

  constructor() {
    makeAutoObservable(this, {
      subagents: observable.ref,
      deleteTarget: observable.ref,
    });
  }

  async loadSubagents() {
    try {
      this.loading = true;
      const subagents = await ipcService.subagents.getSubagents();
      runInAction(() => {
        this.subagents = subagents.filter(subagent => !subagent.isPlugin);
      });
    } catch (error) {
      console.error('Failed to load subagents:', error);
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  setupEventListeners() {
    const unsubscribe = ipcEvent.on('subagents:update', () => {
      this.loadSubagents();
    });
    return unsubscribe;
  }

  promptDeleteSubagent(agent: SubagentData) {
    if (agent.isInner) return;
    this.deleteTarget = agent;
  }

  closeDeleteDialog() {
    this.deleteTarget = null;
    this.deleteLoading = false;
  }

  async confirmDeleteSubagent(): Promise<boolean> {
    if (!this.deleteTarget) return false;

    try {
      this.deleteLoading = true;
      await ipcService.subagents.delete(this.deleteTarget.id);
      await this.loadSubagents();
      runInAction(() => {
        this.closeDeleteDialog();
      });
      return true;
    } catch (error) {
      toastController.error({ title: t`Failed to delete subagent`, error });
      return false;
    } finally {
      runInAction(() => {
        this.deleteLoading = false;
      });
    }
  }

  async duplicateSubagent(id: string) {
    try {
      await ipcService.subagents.duplicate(id);
      await this.loadSubagents();
    } catch (error) {
      toastController.error({ title: t`Failed to duplicate subagent`, error });
    }
  }

  async setDisabled(id: string, disabled: boolean) {
    try {
      await ipcService.subagents.setDisabled(id, disabled);
      this.updateSubagent(id, { disabled });
      await this.loadSubagents();
    } catch (error) {
      toastController.error({ title: t`Failed to update subagent`, error });
    }
  }

  private updateSubagent(id: string, data: Partial<SubagentData>) {
    this.subagents = this.subagents.map(agent => (agent.id === id ? { ...agent, ...data } : agent));
  }
}

interface SubagentSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const SubagentSection = observer(({ settingsPageVM }: SubagentSectionProps) => {
  useLingui();
  const vm = useCreation(() => new SubagentSectionVM(), []);

  useEffect(() => {
    const unsubscribe = vm.setupEventListeners();
    return unsubscribe;
  }, [vm]);

  useEffect(() => {
    vm.loadSubagents();
  }, [vm]);

  const editingMode = settingsPageVM.subagentEditing.mode;
  useEffect(() => {
    if (editingMode === 'list') {
      vm.loadSubagents();
    }
  }, [editingMode, vm]);

  // Display telemetry - only trigger once when initial load completes
  const displayLoggedRef = useRef(false);
  useEffect(() => {
    if (displayLoggedRef.current) return;
    if (!vm.loading && vm.subagents.length >= 0) {
      displayLoggedRef.current = true;
      logSubagentDisplay(vm.subagents);
    }
  }, [vm.loading, vm.subagents]);

  // Register delete callback with parent
  useEffect(() => {
    settingsPageVM.setDeleteSubagentCallback(async (id: string) => {
      const agent = vm.subagents.find(a => a.id === id);
      if (agent) {
        vm.promptDeleteSubagent(agent);
      }
    });
  }, [vm, settingsPageVM]);

  if (vm.loading) return null;

  const { subagentEditing } = settingsPageVM;
  const { mode, form, saving, showDiscardConfirm } = subagentEditing;
  const isBuiltinEditing = subagentEditing.isBuiltin;
  const subagentAgentType = subagentEditing.agentType;
  const shouldUseMultiModelSelector =
    isBuiltinEditing &&
    !!subagentAgentType &&
    BUILTIN_MULTI_MODEL_AGENT_TYPES.has(subagentAgentType);

  const showNameError = form.name.length > 0 || saving;
  const nameError = showNameError ? settingsPageVM.subagentNameError : null;
  const resolveFollowAgentModel = () => {
    return appController.activeProject?.activeSession?.chatboxData.agentModel;
  };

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
            {/* Section title & Add Subagent Button */}
            <div className='flex items-center justify-between'>
              <h3 className='px-0.5 text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                <Trans>Installed subagents</Trans>
              </h3>
              <Button
                variant='brand'
                size={32}
                onPress={() => {
                  logSubagentCreate();
                  settingsPageVM.startCreateSubagent();
                }}
                endContent={<PlusAddIcon size={14} />}
              >
                <Trans>Add subagent</Trans>
              </Button>
            </div>

            {vm.subagents.length > 0 ? (
              <div className='flex flex-col rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
                {vm.subagents.map((agent, index) => (
                  <div key={agent.id}>
                    {index > 0 && <div className='mx-3 h-0 border-t-[0.5px] border-black-clear-8-v2' />}
                    <SubagentCard
                      agent={agent}
                      avatarColor={
                        SUBAGENT_AVATAR_COLORS[index % SUBAGENT_AVATAR_COLORS.length]
                      }
                      onEdit={() => settingsPageVM.startEditSubagent(agent)}
                      onDuplicate={() => vm.duplicateSubagent(agent.id)}
                      onDelete={() => vm.promptDeleteSubagent(agent)}
                      onToggle={isSelected => vm.setDisabled(agent.id, !isSelected)}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <Card className='border border-dashed border-foreground-300'>
                <CardBody className='py-12 text-center'>
                  <p className='text-foreground-500'>
                    <Trans>No subagents configured</Trans>
                  </p>
                  <p className='text-sm text-foreground-400 mt-1'>
                    <Trans>Click "Add subagent" to add your first subagent.</Trans>
                  </p>
                </CardBody>
              </Card>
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
                title={subagentEditing.editingId ? t`Edit subagent` : t`Add subagent`}
                backLabel={t`Back`}
                onBack={() => settingsPageVM.requestExitSubagentEdit()}
                trailing={
                  <div className='flex gap-2'>
                    {subagentEditing.editingId && !isBuiltinEditing && (
                      <IconButton
                        icon={<DeleteIcon />}
                        size={32}
                        tooltip={t`Delete`}
                        className='text-black-clear-65-v2'
                        onPress={() => settingsPageVM.requestDeleteCurrentSubagent()}
                        isDisabled={saving}
                      />
                    )}
                    <Button
                      data-testid='settings-subagent-edit-cancel-button'
                      size={32}
                      variant='secondary'
                      onPress={() => settingsPageVM.requestExitSubagentEdit()}
                      isDisabled={saving}
                    >
                      <Trans>Cancel</Trans>
                    </Button>
                    <Button
                      data-testid='settings-subagent-edit-save-button'
                      size={32}
                      variant='primary'
                      onPress={() => settingsPageVM.saveSubagent()}
                      isLoading={saving}
                      isDisabled={!settingsPageVM.subagentCanSave}
                    >
                      <Trans>Save</Trans>
                    </Button>
                  </div>
                }
              />

              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium text-clear-700' data-testid='subagent-section-label-identifier'>
                  <Trans>Identifier</Trans>
                </label>
                <Input
                  size={32}
                  value={form.name}
                  onValueChange={value => settingsPageVM.setSubagentField('name', value)}
                  placeholder={t`Enter a unique name`}
                  endContent={<span className='text-xs text-clear-500'>{form.name.length}/20</span>}
                  isDisabled={saving || isBuiltinEditing}
                  isInvalid={Boolean(nameError)}
                  errorMessage={nameError ?? undefined}
                />
              </div>

              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium text-clear-700' data-testid='subagent-section-label-model'>
                  <Trans>Model</Trans>
                </label>
                {!isBuiltinEditing ? (
                  <div className='flex items-center gap-2 text-sm'>
                    <AgentIcon className='h-4 w-4 shrink-0' />
                    <Trans>Follow Agent model</Trans>
                  </div>
                ) : shouldUseMultiModelSelector ? (
                  <SubagentMultiModelSelector
                    value={form.model}
                    onChange={value => settingsPageVM.setSubagentField('model', value)}
                    isDisabled={saving}
                  />
                ) : (
                  <SubagentModelSelector
                    value={form.model}
                    onChange={value => settingsPageVM.setSubagentField('model', value)}
                    isDisabled={saving}
                    showFollowAgentModel={subagentAgentType === 'general'}
                    onSelectFollowAgentModel={() => {
                      const resolvedModel = resolveFollowAgentModel();
                      if (resolvedModel && resolvedModel !== form.model) {
                        settingsPageVM.setSubagentField('model', resolvedModel);
                      }
                    }}
                  />
                )}
              </div>

              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium text-clear-700' data-testid='subagent-section-label-description'>
                  <Trans>Description</Trans>
                </label>
                <Textarea
                  value={form.description}
                  onValueChange={value => settingsPageVM.setSubagentField('description', value)}
                  minRows={3}
                  maxRows={6}
                  placeholder={t`Describes the sub-agent's purpose and capabilities. This will be injected into the main agent's context for reasoning`}
                  isDisabled={saving || isBuiltinEditing}
                />
              </div>

              {!isBuiltinEditing && (
                <div className='flex flex-col gap-2'>
                  <label className='text-[13px] font-medium text-clear-700' data-testid='subagent-section-label-prompt'>
                    <Trans>Prompt</Trans>
                  </label>
                  <Textarea
                    value={form.prompt}
                    onValueChange={value => settingsPageVM.setSubagentField('prompt', value)}
                    minRows={10}
                    maxRows={15}
                    placeholder={t`Write the instruction the subagent should follow`}
                    isDisabled={saving}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(vm.deleteTarget)}
        onClose={() => vm.closeDeleteDialog()}
        title={t`Delete this item? This can’t be undone.`}
        description={t`This action cannot be undone. Once deleted, the subagent will be permanently removed.`}
        confirmLabel={t`Delete`}
        cancelLabel={t`Cancel`}
        isLoading={vm.deleteLoading}
        closeOnConfirm={false}
        onConfirm={async () => {
          const success = await vm.confirmDeleteSubagent();
          if (success) {
            settingsPageVM.exitSubagentEdit();
          }
        }}
      />

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        onClose={() => settingsPageVM.closeSubagentDiscardDialog()}
        title={t`Discard unsaved changes?`}
        description={t`You have unsaved changes. Are you sure you want to discard them?`}
        confirmLabel={t`Discard`}
        cancelLabel={t`Cancel`}
        onConfirm={() => settingsPageVM.confirmDiscardSubagentEditing()}
      />
    </>
  );
});
