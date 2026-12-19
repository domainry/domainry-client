import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  Button,
  cn,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Textarea,
} from '@verdent/design';
import {
  Document3Icon,
  ForkIcon,
} from '@verdent/design/icons';
import { Checkbox } from '@verdent/design/v2';
import type { GitBranchRefType } from '@verdent/shared';
import { validBranchName } from '@verdent/shared/functions';
import { useMemoizedFn } from 'ahooks';
import { ChevronDown, GitBranchIcon, X } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { logWorkspace } from '@/components/Chatbox/logWorkspace';
import { toastController } from '@/components/Toast';
import type { ProjectModel } from '../../models/ProjectModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { ipcService } from '../../services/IPCService';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { Expandable } from '../Expandable/Expandable';
import { BranchSelectPanel } from '../Workspace/BranchSelectPanel';

interface CreateWorkspaceContentProps {
  project: ProjectModel;
  onClose: () => void;
  onCreate: (workspace: WorkspaceModel) => void;
  mode?: 'fresh' | 'fork';
  fixedBranch?: string;
}
interface CreateWorkspaceModalProps extends CreateWorkspaceContentProps {
  isOpen: boolean;
}

const MAX_NAME_LENGTH = 100;

const CreateWorkspaceContent = observer((props: CreateWorkspaceContentProps) => {
  useLingui();
  const WORKSPACE_NAME_ERROR = t`Invalid workspace name. Use letters, numbers, dots, hyphens, slashes, underscores, or plus signs only.`;

  const { project, onClose, onCreate, mode = 'fresh', fixedBranch } = props;
  const [worktreeName, setWorktreeName] = useState('');
  const [baseBranch, setBaseBranch] = useState(fixedBranch ?? '');
  const [baseBranchRefType, setBaseBranchRefType] = useState<GitBranchRefType>('local');
  const [isCreating, setIsCreating] = useState(false);
  const [isBranchSelectorOpen, setIsBranchSelectorOpen] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [setupScript, setSetupScript] = useState('');
  const [isSetupScriptExpanded, setIsSetupScriptExpanded] = useState(false);
  const [hasBaseBranchWorktreeWithChanges, setHasBaseBranchWorktreeWithChanges] = useState(false);
  const [copyUncommittedChanges, setCopyUncommittedChanges] = useState(false);
  const isFreshMode = mode === 'fresh';
  const disabled =
    !worktreeName.trim() ||
    (isFreshMode && !baseBranch.trim()) ||
    (!isFreshMode && mode !== 'fork' && !baseBranch.trim());

  const sourceWorkspace = project.baseWorkspace ?? project.visibleWorkspaces[0];
  const branches = sourceWorkspace?.branchInfo.branches ?? [];
  const virtualWorkspaceBranches = new Set(
    project.workspaces.filter(w => w.isVirtual).map(w => w.name),
  );

  const handleCreateWorkspace = async () => {
    if (isCreating || disabled) return;

    if (!validBranchName(worktreeName)) {
      setValidationError(WORKSPACE_NAME_ERROR);
      return;
    }

    setValidationError('');
    setIsCreating(true);
    try {
      const trimmedScript = setupScript.trim();
      if (trimmedScript) {
        await project.updateSettings({ buildScript: trimmedScript });
      }

      const workspace = await project.createWorkspace(worktreeName, baseBranch, {
        copyUncommittedChangesFromBase:
          hasBaseBranchWorktreeWithChanges && copyUncommittedChanges,
        baseBranchRefType,
      });
      onClose();
      onCreate(workspace);
      logWorkspace({
        target: 'create_workspace',
        workspace,
        workspaceName: worktreeName,
        fromBranch: baseBranch,
        hasScript: !!setupScript.trim() || !!project.settings.buildScript,
      });
    } catch (error) {
      const description =
        error instanceof Error && error.message === 'Directory already exists'
          ? t`Directory already exists`
          : undefined;
      toastController.error({
        title: t`Failed to create workspace`,
        ...(description ? { description } : { error }),
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleFetch = useMemoizedFn(async () => {
    if (!sourceWorkspace?.path) return;
    await ipcService.git.gitFetch(project.id, sourceWorkspace.path);
    await sourceWorkspace?.updateBranches();
  });

  useEffect(() => {
    if (!worktreeName) return;
    if (worktreeName.endsWith('/')) return;
    const validateResult = validBranchName(worktreeName);
    if (!validateResult) {
      setValidationError(WORKSPACE_NAME_ERROR);
    } else {
      setValidationError('');
    }
  }, [worktreeName, WORKSPACE_NAME_ERROR]);

  useEffect(() => {
    if (fixedBranch) return;
    const initBranches = async () => {
      await ipcService.git.ensureGitRepo(project.id);
      await sourceWorkspace?.updateBranches();
      const branches = sourceWorkspace?.branchInfo.branches;
      if (branches && branches.length > 0) {
        setBaseBranch(branches[0].name);
        setBaseBranchRefType(branches[0].refType);
      }
    };
    void initBranches();
  }, [project, fixedBranch, sourceWorkspace]);

  useEffect(() => {
    const checkBaseBranchWorktree = async () => {
      try {
        if (mode === 'fork') return;
        const worktrees = await ipcService.git.listWorktrees(project.id);
        const targetWorktree = worktrees.find(w => w.branch === baseBranch);
        if (!targetWorktree) {
          setHasBaseBranchWorktreeWithChanges(false);
          setCopyUncommittedChanges(false);
          return;
        }

        const hasChanges = await ipcService.git.hasUncommittedChanges(
          project.id,
          targetWorktree.path,
        );

        setHasBaseBranchWorktreeWithChanges(hasChanges);
        if (hasChanges) {
          setCopyUncommittedChanges(true);
        }
      } catch (error) {
        console.error('[CreateWorkspaceModal] Failed to check base branch worktree:', error);
        setHasBaseBranchWorktreeWithChanges(false);
        setCopyUncommittedChanges(false);
      }
    };

    if (!baseBranch) {
      setHasBaseBranchWorktreeWithChanges(false);
      setCopyUncommittedChanges(false);
      return;
    }

    void checkBaseBranchWorktree();
  }, [project, baseBranch, mode]);

  const renderLabel = (label: string) => {
    return <div className='text-[13px] font-normal text-black-clear-85-v2 mb-2'>{label}</div>;
  };

  if (mode === 'fork') {
    return <ForkModeContent {...props} />;
  }

  return (
    <>
      {/* Header */}
      <div className='flex items-center gap-2'>
        <div className='flex-auto text-base font-semibold'>
          <Trans>Create new workspace</Trans>
        </div>
        <button
          type='button'
          className='flex-none p-1 rounded hover:bg-black-clear-6-v2 transition-colors'
          onClick={onClose}
        >
          <X size={16} className='text-black-clear-45-v2' />
        </button>
      </div>

      {/* Description */}
      <div className='text-xs text-black-clear-45-v2 mt-3'>
        <Trans>
          A workspace is an isolated space with its own context and files, allowing parallel work
          across multiple workspaces without interference.
        </Trans>
      </div>

      {/* Form */}
      <div className='mt-5'>
        {renderLabel(t`Workspace Name`)}
        <Input
          size='sm'
          onKeyDown={e => {
            if (e.key === 'Enter' && !isComposing) {
              handleCreateWorkspace();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
          classNames={{
            inputWrapper:
              'rounded-[4px] w-full !ring-0 !ring-offset-0 !bg-background-feed-AI-background-v2 border-border-clear-6-4-v2 border-[1px] h-[32px] min-h-[32px]',
            input: 'placeholder:text-black-clear-25-v2 text-sm',
          }}
          placeholder={t`your-workspace-name`}
          autoFocus
          value={worktreeName}
          onValueChange={v => setWorktreeName(v.slice(0, MAX_NAME_LENGTH))}
          startContent={
            <Document3Icon className='w-4 h-4 flex-none text-status-success-success-v2' />
          }
          endContent={
            <span className='text-black-clear-25-v2 text-xs'>
              {worktreeName.length}/{MAX_NAME_LENGTH}
            </span>
          }
        />
        <div
          className={`overflow-hidden transition-all duration-200 ${validationError ? 'max-h-20 opacity-100' : 'max-h-0 opacity-0'}`}
        >
          <div className='p-1 text-black-clear-65-v2 text-xs'>{validationError}</div>
        </div>

        {/* From Branch */}
        <div className='mt-3'>
          <div className='rounded-[4px] border border-black-clear-15-v2 bg-background-feed-AI-black-background-v2 overflow-hidden'>
            <div className='p-3'>
              <div className='text-xs font-semibold text-black-clear-85-v2'>
                <Trans>Create from branch</Trans>
              </div>
              <div className='text-xs text-black-clear-45-v2 mt-1'>
                <Trans>
                  Create a workspace from an existing branch to work in parallel and merge
                  back when ready.
                </Trans>
              </div>
            </div>

            <div className='px-3 pb-3'>
              <div className='border-t border-dashed border-black-clear-15-v2 pt-3'>
                {renderLabel(t`From Branch`)}
                <Popover
                  isOpen={isBranchSelectorOpen}
                  onOpenChange={setIsBranchSelectorOpen}
                  placement='bottom'
                  triggerScaleOnOpen={false}
                >
                  <PopoverTrigger className='outline-none w-full'>
                    <div
                      role='button'
                      tabIndex={0}
                      className='flex items-center gap-1 px-2 h-[32px] rounded-[4px] border border-border-clear-6-4-v2 bg-black-clear-4-v2'
                    >
                      <GitBranchIcon size={12} className='text-black-clear-65-v2 flex-none' />
                      <span className='text-xs text-black-clear-85-v2 flex-1 truncate'>
                        {baseBranch || t`Select branch`}
                      </span>
                      <ChevronDown size={12} className='text-black-clear-65-v2 flex-none' />
                    </div>
                  </PopoverTrigger>
                  <PopoverContent className='p-0 shadow-md'>
                    <BranchSelectPanel
                      branches={branches}
                      viewportWidth={480}
                      viewportHeight={260}
                      currentBranch={branches.find(b => b.name === baseBranch)}
                      enableFetch
                      onFetch={handleFetch}
                      getDisableTips={branch =>
                        virtualWorkspaceBranches.has(branch.name)
                          ? t`Already used by another workspace`
                          : undefined
                      }
                      onSelect={branch => {
                        setBaseBranch(branch.name);
                        setBaseBranchRefType(branch.refType);
                        setIsBranchSelectorOpen(false);
                      }}
                      onClose={() => setIsBranchSelectorOpen(false)}
                    />
                  </PopoverContent>
                </Popover>

                {hasBaseBranchWorktreeWithChanges && (
                  <div className='mt-2 text-[0px]'>
                    <Checkbox
                      isSelected={copyUncommittedChanges}
                      onValueChange={setCopyUncommittedChanges}
                      size='sm'
                    >
                      <span className='text-black-clear-45-v2 text-[12px]'>
                        <Trans>Copy uncommitted changes into the new workspace</Trans>
                      </span>
                    </Checkbox>
                  </div>
                )}

                {!project.settings.buildScript && (
                  <>
                    <div
                      className='flex items-center justify-start gap-1 cursor-pointer mt-3'
                      onClick={() => setIsSetupScriptExpanded(!isSetupScriptExpanded)}
                    >
                      <span className='text-xs text-black-clear-45-v2'>
                        <Trans>Optional: add a setup script</Trans>
                      </span>
                      <ChevronDown
                        size={12}
                        className={cn(
                          'text-black-clear-45-v2 transition-transform',
                          isSetupScriptExpanded && 'rotate-180',
                        )}
                      />
                    </div>
                    <Expandable isExpanded={isSetupScriptExpanded} duration={0.2}>
                      <div className='mt-3'>
                        <Textarea
                          size='sm'
                          placeholder={t`# pnpm install ...`}
                          value={setupScript}
                          onValueChange={setSetupScript}
                          minRows={3}
                          classNames={{
                            inputWrapper:
                              'rounded-[4px] !ring-0 !ring-offset-0 !bg-background-feed-AI-background-v2 border-border-clear-6-4-v2 border-[1px]',
                            input: 'placeholder:text-black-clear-25-v2 text-xs font-mono',
                          }}
                        />
                        <div className='text-xs text-black-clear-45-v2 mt-1'>
                          <Trans>This script will run after the workspace is created</Trans>
                        </div>
                      </div>
                    </Expandable>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer buttons */}
        <div className='flex items-center justify-end gap-3 mt-6'>
          <Button
            variant='flat'
            size='sm'
            className='text-[13px] font-semibold rounded-[4px] bg-black-clear-6-v2 text-black-clear-85-v2 px-5 h-[32px]'
            role='button'
            onPress={onClose}
          >
            <Trans>Cancel</Trans>
          </Button>
          <Button
            isDisabled={disabled || isCreating || !!validationError}
            size='sm'
            variant='solid'
            className='text-[13px] font-semibold rounded-[4px] bg-button-solid-main-v2 text-white-clear-100-v2 px-5 h-[32px]'
            onPress={handleCreateWorkspace}
            isLoading={isCreating}
          >
            <Trans>Create workspace</Trans>
          </Button>
        </div>
      </div>
    </>
  );
});

const ForkModeContent = observer((props: CreateWorkspaceContentProps) => {
  useLingui();
  const WORKSPACE_NAME_ERROR = t`Invalid workspace name. Use letters, numbers, dots, hyphens, slashes, underscores, or plus signs only.`;

  const { project, onClose, onCreate, fixedBranch } = props;
  const [worktreeName, setWorktreeName] = useState('');
  const [baseBranch, setBaseBranch] = useState(fixedBranch ?? '');
  const [baseBranchRefType, setBaseBranchRefType] = useState<GitBranchRefType>('local');
  const [isCreating, setIsCreating] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [setupScript, setSetupScript] = useState('');
  const [isSetupScriptExpanded, setIsSetupScriptExpanded] = useState(false);

  const disabled = !worktreeName.trim();

  const handleCreateWorkspace = async () => {
    if (isCreating || disabled) return;

    if (!validBranchName(worktreeName)) {
      setValidationError(WORKSPACE_NAME_ERROR);
      return;
    }

    setValidationError('');
    setIsCreating(true);
    try {
      if (setupScript.trim()) {
        await project.updateSettings({ buildScript: setupScript.trim() });
      }

      const workspace = await project.createWorkspace(worktreeName, baseBranch, {
        baseBranchRefType,
      });
      onClose();
      onCreate(workspace);
      logWorkspace({
        target: 'create_workspace',
        workspace,
        workspaceName: worktreeName,
        fromBranch: baseBranch,
        hasScript: !!setupScript.trim() || !!project.settings.buildScript,
      });
    } catch (error) {
      toastController.error({ title: t`Failed to create workspace`, error });
    } finally {
      setIsCreating(false);
    }
  };

  useEffect(() => {
    if (!worktreeName) return;
    if (worktreeName.endsWith('/')) return;
    const validateResult = validBranchName(worktreeName);
    if (!validateResult) {
      setValidationError(WORKSPACE_NAME_ERROR);
    } else {
      setValidationError('');
    }
  }, [worktreeName, WORKSPACE_NAME_ERROR]);

  useEffect(() => {
    if (fixedBranch) return;
    const initBranches = async () => {
      await ipcService.git.ensureGitRepo(project.id);
      const sourceWorkspace = project.baseWorkspace ?? project.visibleWorkspaces[0];
      await sourceWorkspace?.updateBranches();
      const branches = sourceWorkspace?.branchInfo.branches;
      if (branches && branches.length > 0) {
        setBaseBranch(branches[0].name);
        setBaseBranchRefType(branches[0].refType);
      }
    };
    void initBranches();
  }, [project, fixedBranch]);

  const renderLabel = (label: string) => {
    return <div className='text-[13px] font-normal text-black-clear-85-v2 mb-2'>{label}</div>;
  };

  return (
    <>
      {/* Header */}
      <div className='flex items-center gap-2'>
        <ForkIcon size={20} className='flex-none' />
        <div className='flex-auto text-base font-semibold'>
          <Trans>Duplicate Task in New Workspace</Trans>
        </div>
        <button
          type='button'
          className='flex-none p-1 rounded hover:bg-black-clear-6-v2 transition-colors'
          onClick={onClose}
        >
          <X size={16} className='text-black-clear-45-v2' />
        </button>
      </div>

      {/* Description */}
      <div className='text-xs text-black-clear-45-v2 mt-3'>
        <Trans>
          Duplicate Task into a new workspace preserves your existing code and gives you an isolated
          space to explore alternate implementations.
        </Trans>
      </div>

      {/* Form */}
      <div className='mt-5'>
        {renderLabel(t`Workspace Name`)}
        <Input
          size='sm'
          onKeyDown={e => {
            if (e.key === 'Enter' && !isComposing) {
              handleCreateWorkspace();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
          classNames={{
            inputWrapper:
              'rounded-[4px] w-full !ring-0 !ring-offset-0 !bg-background-feed-AI-background-v2 border-border-clear-6-4-v2 border-[1px] h-[32px] min-h-[32px]',
            input: 'placeholder:text-black-clear-25-v2 text-sm',
          }}
          placeholder={t`your-workspace-name`}
          autoFocus
          value={worktreeName}
          onValueChange={v => setWorktreeName(v.slice(0, MAX_NAME_LENGTH))}
          startContent={
            <Document3Icon className='w-4 h-4 flex-none text-status-success-success-v2' />
          }
          endContent={
            <span className='text-black-clear-25-v2 text-xs'>
              {worktreeName.length}/{MAX_NAME_LENGTH}
            </span>
          }
        />
        <div
          className={`overflow-hidden transition-all duration-200 ${validationError ? 'max-h-20 opacity-100' : 'max-h-0 opacity-0'}`}
        >
          <div className='p-1 text-black-clear-65-v2 text-xs'>{validationError}</div>
        </div>

        {/* Branch selector card */}
        <div className='mt-3 p-3 rounded-[4px] border border-black-clear-6-v2 bg-background-feed-AI-black-background-v2 overflow-hidden'>
          <div>
            <div className='text-black-clear-100-v2 text-[12px] flex items-center gap-1'>
              <span className='text-black-clear-65-v2 text-[12px] font-[600]'>
                <Trans>From Branch:</Trans>
              </span>
              <GitBranchIcon size={12} className='text-black-clear-65-v2 flex-none' />
              <span className='text-left truncate font-[600] text-black-clear-65-v2'>
                {baseBranch}
              </span>
            </div>
          </div>

          {!project.settings.buildScript && (
            <div className='my-3 border-t border-black-clear-15-v2 border-dotted'></div>
          )}
          {!project.settings.buildScript && (
            <div
              className='flex items-center justify-start gap-2 cursor-pointer'
              onClick={() => setIsSetupScriptExpanded(!isSetupScriptExpanded)}
            >
              <span className='text-xs text-black-clear-45-v2'>
                <Trans>Optional: add a setup script</Trans>
              </span>
              <ChevronDown
                size={12}
                className={cn(
                  'text-black-clear-45-v2 transition-transform',
                  isSetupScriptExpanded && 'rotate-180',
                )}
              />
            </div>
          )}
          {!project.settings.buildScript && (
            <Expandable isExpanded={isSetupScriptExpanded} duration={0.2}>
              <div className='mt-3'>
                <Textarea
                  size='sm'
                  placeholder={t`# pnpm install ...`}
                  value={setupScript}
                  onValueChange={setSetupScript}
                  minRows={3}
                  classNames={{
                    inputWrapper:
                      'rounded-[4px] !ring-0 !ring-offset-0 !bg-background-feed-AI-background-v2 border-border-clear-6-4-v2 border-[1px]',
                    input: 'placeholder:text-black-clear-25-v2 text-xs font-mono',
                  }}
                />
                <div className='text-xs text-black-clear-45-v2 mt-1'>
                  <Trans>This script will run after the workspace is created</Trans>
                </div>
              </div>
            </Expandable>
          )}
        </div>

        {/* Footer buttons */}
        <div className='flex items-center justify-end gap-3 mt-6'>
          <Button
            variant='flat'
            size='sm'
            className='text-[13px] font-semibold rounded-[4px] bg-black-clear-6-v2 text-black-clear-85-v2 px-5 h-[32px]'
            role='button'
            onPress={onClose}
          >
            <Trans>Cancel</Trans>
          </Button>
          <Button
            isDisabled={disabled || isCreating || !!validationError}
            size='sm'
            variant='solid'
            className='text-[13px] font-semibold rounded-[4px] bg-button-solid-main-v2 text-white-clear-100-v2 px-5 h-[32px]'
            onPress={handleCreateWorkspace}
            isLoading={isCreating}
          >
            <Trans>Create workspace</Trans>
          </Button>
        </div>
      </div>
    </>
  );
});

export const CreateWorkspaceModal = (props: CreateWorkspaceModalProps) => {
  const { project, isOpen, onClose, onCreate, mode, fixedBranch } = props;

  return (
    <Modal hideCloseButton backdrop='blur' isOpen={isOpen} onClose={onClose}>
      <ModalContent className='w-[560px] max-w-[auto] popover px-5 py-6'>
        {isOpen && (
          <CreateWorkspaceContent
            project={project}
            onClose={onClose}
            onCreate={onCreate}
            mode={mode}
            fixedBranch={fixedBranch}
          />
        )}
      </ModalContent>
    </Modal>
  );
};
