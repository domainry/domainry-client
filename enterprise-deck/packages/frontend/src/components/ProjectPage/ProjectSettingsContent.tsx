import { logRulesAction } from '@/components/SettingsPage/logRules';
import { toastController } from '@/components/Toast';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  DeleteIcon,
  Folder2Icon,
  ProjectFolderIcon,
  ProjectRulesIcon,
  SetUpIcon,
  SidebarSkillsIcon,
} from '@verdent/design/icons';
import {
  Button,
  Input as FormInput,
  Textarea as FormTextarea,
  IconButton,
} from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { ipcService } from '../../services/IPCService';
import { useMemoizedFn } from '../../utils/useMemoizedFn';
import type { ChatboxController } from '../Chatbox/ChatboxController';

import { showLocalProjectDeleteConfirmation } from '../ProjectDeletion/showLocalProjectDeleteConfirmation';
import { ProjectGroupedSkillSection } from '../SettingsPage/ProjectGroupedSkillSection';
import {
  SettingsBody,
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsContent,
  SettingsGroup,
  SettingsHeader,
  SettingsNavGroupTitle,
  SettingsSidebar,
  SettingsTabItem,
  settingsInputClassNames,
  settingsTextareaClassNames,
} from '../SettingsPage/SettingsComponents';
import { SettingsRulesEditor } from '../SettingsPage/SettingsRulesEditor';
import { ProjectRuleDraft } from './projectRuleDraft';
import { logProjectSettingDisplay } from './logProjectSetting';

interface ProjectSettingsContentProps {
  project: ProjectModel;
  onClose: () => void;
  initialSection?: ProjectSettingsSection;
  initialSkillsTab?: 'recommended' | 'installed';
  addToChatController?: ChatboxController | null;
  workspace?: WorkspaceModel;
}

function onRuleSaveError(error: unknown) {
  toastController.error({ title: t`Failed to update project rules`, error });
}

const activeConfigFile = 'AGENTS.md';
const AGENTS_MD_PLACEHOLDER = `# Sample AGENTS.md file

## Dev environment tips
- Use \`pnpm dlx turbo run where <project_name>\` to jump to a package instead of scanning with \`ls\`.
- Run \`pnpm install --filter <project_name>\` to add the package to your workspace so Vite, ESLint, and TypeScript can see it.
- Use \`pnpm create vite@latest <project_name> -- --template react-ts\` to spin up a new React + Vite package with TypeScript checks ready.`;

export type ProjectSettingsSection = 'basic' | 'rules' | 'workspace' | 'skills';

export const ProjectSettingsContent = observer(
  ({
    project,
    onClose,
    initialSection = 'basic',
    initialSkillsTab = 'recommended',
    addToChatController,
    workspace,
  }: ProjectSettingsContentProps) => {
    useLingui();

    useEffect(() => {
      logProjectSettingDisplay({ activeSection: initialSection });
    }, []);

    const [activeSection, setActiveSection] = useState<ProjectSettingsSection>(() =>
      initialSection === 'workspace' && !project.capabilities.workspaceSettings
        ? 'basic'
        : initialSection,
    );

    const [name, setName] = useState('');
    const [path, setPath] = useState('');
    const [runScript, setRunScript] = useState('');
    const [buildScript, setBuildScript] = useState('');
    const [worktreeFolder, setWorktreeFolder] = useState('');
    const [projectRulesContent, setProjectRulesContent] = useState('');
    const rules = useRef<ProjectRuleDraft | null>(null);
    const [rulesReady, setRulesReady] = useState(false);

    // Refs for auto-save on unmount
    const nameRef = useRef(name);
    const runScriptRef = useRef(runScript);
    const buildScriptRef = useRef(buildScript);
    const worktreeFolderRef = useRef(worktreeFolder);
    // Sync refs with state
    useEffect(() => {
      nameRef.current = name;
    }, [name]);
    useEffect(() => {
      runScriptRef.current = runScript;
    }, [runScript]);
    useEffect(() => {
      buildScriptRef.current = buildScript;
    }, [buildScript]);
    useEffect(() => {
      worktreeFolderRef.current = worktreeFolder;
    }, [worktreeFolder]);
    useEffect(() => {
      const { id, path } = project;
      let closed = false;
      setRulesReady(false);
      const load = async () => {
        const result = await ipcService.file.readProjectVerdentFile(id, path, activeConfigFile);
        if (closed) return;
        if (!result.success) throw Error('AGENTS.md');
        const text = result.data ?? '';
        rules.current = new ProjectRuleDraft(text, async (next, previous) => {
          await ipcService.file.writeProjectVerdentFile(id, path, activeConfigFile, next);
          logRulesAction({
            page: 'rules',
            target: !previous ? 'project_add' : !next ? 'project_delete' : 'project_update',
            userRulesCreated: false,
            projectRulesCreated: !!next,
          });
        });
        setProjectRulesContent(text);
        setRulesReady(true);
      };
      void load().catch(error => {
        if (!closed) toastController.error({ title: t`Failed to load project rules`, error });
      });
      return () => {
        closed = true;
        void rules.current?.save().catch(onRuleSaveError);
        rules.current = null;
      };
    }, [project.id, project.path]);

    useEffect(() => {
      if (project) {
        setName(project.name);
        setPath(project.path);
        setRunScript(project.settings.runScript || '');
        setBuildScript(project.settings.buildScript || '');
        setWorktreeFolder(project.settings.worktreeFolder || '');
      }
    }, [project, project.name, project.path, workspace]);

    const saveName = useMemoizedFn(async () => {
      const currentName = nameRef.current;
      if (currentName && currentName !== project.name) {
        try {
          await project.rename(currentName);
        } catch (error) {
          toastController.error({ title: t`Failed to update project name`, error });
        }
      }
    });

    const saveWorkspaceSettings = useMemoizedFn(async () => {
      const currentSettings = {
        runScript: project.settings.runScript || '',
        buildScript: project.settings.buildScript || '',
        worktreeFolder: project.settings.worktreeFolder || '',
      };
      const newRunScript = runScriptRef.current;
      const newBuildScript = buildScriptRef.current;
      const newWorktreeFolder = worktreeFolderRef.current;

      if (
        newRunScript !== currentSettings.runScript ||
        newBuildScript !== currentSettings.buildScript ||
        newWorktreeFolder !== currentSettings.worktreeFolder
      ) {
        try {
          await project.updateSettings({
            runScript: newRunScript,
            buildScript: newBuildScript,
            worktreeFolder: newWorktreeFolder,
          });
        } catch (error) {
          toastController.error({ title: t`Failed to update workspace settings`, error });
        }
      }
    });

    // Unmount / Project change cleanup
    useEffect(() => {
      return () => {
        saveName();
        saveWorkspaceSettings();
      };
    }, [project, workspace, saveName, saveWorkspaceSettings]);

    // Auto-save handlers
    const handleNameBlur = async () => {
      if (name && name !== project.name) {
        try {
          await project.rename(name);
        } catch (error) {
          toastController.error({ title: t`Failed to update project name`, error });
          setName(project.name);
        }
      }
    };

    const handlePathChange = async (newPath: string) => {
      if (newPath && newPath !== project.path) {
        try {
          await project.updatePath(newPath);
          setPath(newPath);
          // Path update success toast removed per request? Or just for auto-saves?
          // User asked "保存不需要 toast", implies auto-saves.
          // Path change is explicit action but let's be consistent or minimal.
          // Keeping toast here as it's a big action usually.
          // Actually user said "1. 保存不需要 toast", general statement.
          // I will remove it here too to be safe.
        } catch (error) {
          toastController.error({ title: t`Failed to update project path`, error });
          setPath(project.path);
        }
      }
    };

    const handleSelectProjectDirectory = async () => {
      try {
        const result = await ipcService.file.openDirectoryDialog({
          title: t`Select project directory`,
          buttonLabel: t`Select`,
          defaultPath: path,
        });
        if (result.success && result.data) {
          await handlePathChange(result.data);
        }
      } catch (error) {
        toastController.error({ title: t`Failed to open directory dialog`, error });
      }
    };

    const renderBasicContent = () => (
      <div className='flex w-full flex-col gap-6 pb-5'>
        <SettingsGroup title={<Trans>Project details</Trans>}>
          <SettingsCard>
            <SettingsCardRow
              className='settings-card-row--stack settings-card-row--stack-wide'
              label={<Trans>Project Name</Trans>}
            >
              <FormInput
                size={36}
                className='w-[520px] max-w-full'
                value={name}
                onValueChange={setName}
                onBlur={handleNameBlur}
                placeholder={t`Project Name`}
                aria-label={t`Project Name`}
                classNames={settingsInputClassNames}
              />
            </SettingsCardRow>

            {project.capabilities.projectPathSettings && (
              <>
                <SettingsCardDivider />
                <SettingsCardRow
                  className='settings-card-row--stack settings-card-row--stack-wide'
                  label={<Trans>Project Path</Trans>}
                  description={
                    (
                      <Trans>The local directory path where your project files are located.</Trans>
                    )
                  }
                >
                  <FormInput
                    size={36}
                    className='w-[520px] max-w-full'
                    placeholder={t`Select project directory…`}
                    aria-label={t`Project Path`}
                    value={path || ''}
                    readOnly
                    classNames={{
                      ...settingsInputClassNames,
                      input: `${settingsInputClassNames.input} cursor-pointer pr-7`,
                      inputWrapper: `${settingsInputClassNames.inputWrapper} cursor-pointer`,
                      innerWrapper: 'relative',
                    }}
                    endContent={
                      <IconButton
                        size={24}
                        icon={<Folder2Icon size={16} />}
                        className='absolute right-0 top-1/2 -translate-y-1/2'
                        aria-label={t`Select project directory`}
                        onPress={() => void handleSelectProjectDirectory()}
                      />
                    }
                    onClick={() => void handleSelectProjectDirectory()}
                  />
                </SettingsCardRow>
              </>
            )}
          </SettingsCard>
        </SettingsGroup>

        <SettingsGroup title={<Trans>Danger Zone</Trans>}>
          <SettingsCard>
            <SettingsCardRow
              label={<Trans>Delete project</Trans>}
              description={(
                  <Trans>
                    Deleting a project removes its tasks and chat history only. Your local files
                    will not be modified.
                  </Trans>
                )
              }
            >
              <Button
                variant='danger'
                size={32}
                startContent={<DeleteIcon size={16} />}
                onPress={async () => {
                        const confirmed = await showLocalProjectDeleteConfirmation(project.name);
                        if (!confirmed) return;
                        await appController.deleteProject(project.id, {
                          source: project.sourceKind,
                        });
                      }
                }
                aria-label={t`Delete project`}
              >
                <Trans>Delete this project</Trans>
              </Button>
            </SettingsCardRow>
          </SettingsCard>
        </SettingsGroup>

      </div>
    );

    const renderRulesContent = () => (
      <div className='flex h-full min-h-0 w-full flex-col pb-5'>
        <SettingsGroup
          className='min-h-0 flex-1'
          title='AGENTS.md'
        >
          <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
            <Trans>
              Edit your project rules using{' '}
              <span className='text-black-clear-65-v2'>{activeConfigFile}</span> to control agent
              behavior and responses for all tasks in this project.
            </Trans>
          </p>
          {rulesReady && (
            <SettingsRulesEditor
              className='min-h-[280px] flex-1'
              height='100%'
              value={projectRulesContent}
              onChange={text => {
                if (rules.current) rules.current.text = text;
                setProjectRulesContent(text);
              }}
              onBlur={() => void rules.current?.save().catch(onRuleSaveError)}
              emptyContent={AGENTS_MD_PLACEHOLDER}
            />
          )}
        </SettingsGroup>
      </div>
    );

    const handleWorkspaceSettingsBlur = async () => {
      await saveWorkspaceSettings();
    };

    const renderWorkspaceContent = () => (
      <div className='flex w-full flex-col gap-6 pb-5'>
        <SettingsGroup title={<Trans>Workspace defaults</Trans>}>
          <SettingsCard>
            <SettingsCardRow
              className='settings-card-row--stack settings-card-row--stack-wide'
              label={<Trans>Workspace Folder</Trans>}
              description={
                <Trans>
                  The folder where git worktrees will be created. Recommended to use default
                  '.worktrees' for automatic branch merging.
                </Trans>
              }
            >
              <FormInput
                size={36}
                className='w-[520px] max-w-full'
                aria-label={t`Workspace Folder`}
                placeholder='.worktrees'
                value={worktreeFolder}
                onValueChange={setWorktreeFolder}
                onBlur={handleWorkspaceSettingsBlur}
                classNames={{
                  ...settingsInputClassNames,
                  input: `${settingsInputClassNames.input} pr-7`,
                  innerWrapper: 'relative',
                }}
                endContent={
                  <IconButton
                    size={24}
                    icon={<Folder2Icon size={16} />}
                    className='absolute right-0 top-1/2 -translate-y-1/2'
                    aria-label={t`Select workspace directory`}
                    onPress={async () => {
                      try {
                        const result = await ipcService.file.openDirectoryDialog({
                          title: t`Select workspace directory`,
                          buttonLabel: t`Select`,
                        });
                        if (result.success && result.data) {
                          setWorktreeFolder(result.data);
                          await project.updateSettings({
                            runScript,
                            buildScript,
                            worktreeFolder: result.data,
                          });
                        }
                      } catch (error) {
                        toastController.error({
                          title: t`Failed to open directory dialog`,
                          error,
                        });
                      }
                    }}
                  />
                }
              />
            </SettingsCardRow>

            <SettingsCardDivider />

            <SettingsCardRow
              className='!items-stretch flex-col gap-2'
              label={<Trans>Setup Script</Trans>}
              description={
                <Trans>
                  The script to run when a new workspace is created. Recommended to set up if you
                  want to install dependencies or build the project.
                </Trans>
              }
            >
              <FormTextarea
                className='w-full'
                aria-label={t`Setup Script`}
                placeholder={t`# Example setup script \n# Install Dependencies \npnpm i\n# Build \npnpm run build`}
                value={buildScript}
                onValueChange={setBuildScript}
                onBlur={handleWorkspaceSettingsBlur}
                minRows={3}
                classNames={{
                  ...settingsTextareaClassNames,
                  input: `${settingsTextareaClassNames.input} font-mono`,
                }}
              />
            </SettingsCardRow>
          </SettingsCard>
        </SettingsGroup>
      </div>
    );

    const getSectionHeader = () => {
      switch (activeSection) {
        case 'basic':
          return {
            title: t`Basic Information`,
            description: t`Manage basic project settings and danger zone`,
          };
        case 'rules':
          return {
            title: t`Project Rules`,
            description: t`Configure agent behavior for this project`,
          };

        case 'workspace':
          return {
            title: t`Workspace`,
            description: t`Configure git worktree and build settings`,
          };
        case 'skills':
          return {
            title: t`Skills`,
            description: t`Turn best practices into reusable capabilities for consistent automated execution`,
          };
      }
    };

    return (
      <>
        <SettingsBody>
          <SettingsSidebar title={t`Project Settings`} collapseOnNarrow>
            <div className='settings-sidebar-nav-group mx-3'>
              <div className='flex flex-col space-y-1'>
                <SettingsNavGroupTitle>
                  <Trans>Project</Trans>
                </SettingsNavGroupTitle>
                <SettingsTabItem
                  active={activeSection === 'basic'}
                  data-testid='project-settings-tab-basic'
                  onClick={() => setActiveSection('basic')}
                  icon={<SetUpIcon size={16} />}
                  label={t`Basic Information`}
                />
                <SettingsTabItem
                  active={activeSection === 'rules'}
                  data-testid='project-settings-tab-rules'
                  onClick={() => setActiveSection('rules')}
                  icon={<ProjectRulesIcon size={16} />}
                  label={t`Project Rules`}
                />
                <SettingsTabItem
                  active={activeSection === 'skills'}
                  data-testid='project-settings-tab-skills'
                  onClick={() => setActiveSection('skills')}
                  icon={<SidebarSkillsIcon size={16} />}
                  label={t`Skills`}
                />
                {(
                  project.capabilities.workspaceSettings && (
                    <SettingsTabItem
                      active={activeSection === 'workspace'}
                      data-testid='project-settings-tab-workspace'
                      onClick={() => setActiveSection('workspace')}
                      icon={<ProjectFolderIcon size={16} />}
                      label={t`Workspace`}
                    />
                  )
                )}

              </div>
            </div>
          </SettingsSidebar>

          <div className='relative flex min-h-0 min-w-0 flex-auto flex-col overflow-hidden bg-background-manager-background-v2'>
            <SettingsHeader
              title={getSectionHeader().title}
              description={getSectionHeader().description}
            />

            <SettingsContent
              noScroll={activeSection === 'skills'}
              className={
                activeSection === 'rules' || activeSection === 'skills'
                  ? 'flex h-full flex-col'
                  : ''
              }
            >
              {activeSection === 'basic' && renderBasicContent()}
              {activeSection === 'rules' && renderRulesContent()}
              {activeSection === 'workspace' &&
                project.capabilities.workspaceSettings &&
                renderWorkspaceContent()}

              {activeSection === 'skills' && (
                <ProjectGroupedSkillSection
                  project={project}
                  variant='full'
                  initialCatalogTab={initialSkillsTab}
                  addToChatController={addToChatController}
                  onClose={onClose}
                />
              )}
            </SettingsContent>
          </div>
        </SettingsBody>

      </>
    );
  },
);
