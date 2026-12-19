import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@verdent/design';
import {
  ArrowDownAIcon,
  BackIcon,
  CheckIcon,
  ClosureIcon,
  Document3Icon,
  ExpandLargeWindowIcon,
  Folder2Icon,
  Folder3Icon,
  RepositoryIcon,
  SearchIcon,
} from '@verdent/design/icons';
import fuzzysort from 'fuzzysort';
import { Trash2 } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import {
  type ComponentProps,
  forwardRef,
  type MouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '../../../../models/AppController';
import type { ProjectModel } from '../../../../models/ProjectModel';
import type { WorkspaceModel } from '../../../../models/WorkspaceModel';
import {
  type CloneProgressEvent,
} from '../../../../services/cloneProgress';
import {
  applyCloneEvent,
  finishClone,
  startClone,
} from '../../../../services/cloneProgressStore';
import { ipcService } from '../../../../services/IPCService';
import type { GitHubRepo } from '../../../../types/github';
import { resolveIntegrationBaseUrl } from '../../../../utils/integrationBaseUrl';
import { appViewModel } from '../../../AppViewModel';
import {
  logProjectNew,
  logProjectOpen,
  logProjectSelectorOpen,
  type ProjectSource,
} from '../../../HomePage/logHome';
import { renderHighlightedText } from '../../../renderHighlightText';
import { SearchSelector } from '../../../Selector/SearchSelector';
import { SelectorItem } from '../../../Selector/SelectorItem';
import { ConfirmDialog } from '../../../SettingsPage/ConfirmDialog';
import { withNgrokBypassHeader } from '../../../SettingsPage/integrationUtils';
import ShinyText from '../../../ShinyText';
import {
  filterProjectItemsByRuntime,
  type NewTaskProjectRuntime,
  normalizeProjectRuntime,
  projectRuntimeLocation,
  shouldClearSelectedProjectOnRuntimeChange,
} from './newTaskProjectRuntime';

const PER_PAGE = 100;

const SELECTOR_POPOVER_MOTION_PROPS = {
  variants: {
    initial: { opacity: 0, scaleY: 0.92, y: -4 },
    enter: {
      opacity: 1,
      scaleY: 1,
      y: 0,
      transition: { duration: 0.18, ease: 'easeOut' },
    },
    exit: {
      opacity: 0,
      scaleY: 0.96,
      y: -2,
      transition: { duration: 0.12, ease: 'easeIn' },
    },
  },
} satisfies NonNullable<ComponentProps<typeof Popover>['motionProps']>;

interface RepoSearchItem {
  id: string;
  kind: 'repo';
  repo: GitHubRepo;
}

type SelectorListItem = RepoSearchItem;

interface GitHubStatusPayload {
  account_connected?: boolean;
  installation_connected?: boolean;
  connected?: boolean;
  github_login?: string;
  installation_id?: number;
  installation_owner_login?: string;
  installation_owner_type?: string;
  installation_url?: string;
}

const GitHubMark = ({ className = 'size-4' }: { className?: string }) => (
  <svg className={className} viewBox='0 0 24 24' fill='currentColor'>
    <path d='M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z' />
  </svg>
);

function unwrapData<T>(payload: unknown): T {
  const objectPayload = payload as { data?: T };
  return (objectPayload?.data ?? payload) as T;
}

function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  const trimmed = url
    .trim()
    .replace(/\.git$/, '')
    .replace(/\/$/, '');
  if (!trimmed) return null;

  // SCP-like SSH form: git@github.com:owner/repo
  const scpMatch = trimmed.match(/^(?:[\w.-]+@)?github\.com:([^/]+)\/([^/]+)$/);
  if (scpMatch) return { owner: scpMatch[1], repo: scpMatch[2] };

  // ssh://[user@]github.com[:port]/owner/repo
  const sshMatch = trimmed.match(
    /^ssh:\/\/(?:[\w.-]+@)?github\.com(?::\d+)?\/([^/]+)\/([^/]+)$/,
  );
  if (sshMatch) return { owner: sshMatch[1], repo: sshMatch[2] };

  // http(s)://[www.]github.com/owner/repo[/...] or bare github.com/owner/repo
  const httpMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/]+)/,
  );
  if (httpMatch) return { owner: httpMatch[1], repo: httpMatch[2] };

  // Shorthand: owner/repo
  const shortMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (shortMatch) return { owner: shortMatch[1], repo: shortMatch[2] };

  return null;
}

interface WorkspaceSearchItem {
  id: string;
  project: ProjectModel;
  workspace: WorkspaceModel;
  displayName: string;
  searchHighlights?: [number, number][];
}

type ProjectListTab = 'recent' | 'github';

function SelectedProjectIcon({
  project,
  className,
}: {
  project: ProjectModel;
  className: string;
}) {
  if (project.type === 'remote') {
    return <RepositoryIcon size={16} className={className} />;
  }
  return <Folder2Icon size={16} className={className} />;
}

function workspaceSearchItemId(workspace: WorkspaceModel): string {
  return workspace.key;
}

function isWorkspaceSearchItemSelected(
  item: WorkspaceSearchItem,
  selectedProject: ProjectModel | undefined,
  selectedWorkspace: WorkspaceModel | undefined,
): boolean {
  return selectedProject?.key === item.project.key && selectedWorkspace?.key === item.workspace.key;
}

export interface NewTaskProjectSelectorRef {
  open: () => void;
  showTooltipMessage: () => void;
}

export interface NewTaskProjectSelectorProps {
  projects: ProjectModel[];
  selectedProject: ProjectModel | undefined;
  selectedWorkspace: WorkspaceModel | undefined;
  selectedRuntime: NewTaskProjectRuntime;
  onSelect: (project: ProjectModel, workspace: WorkspaceModel) => void;
  onClear: () => void;
  onRuntimeChange: (runtime: NewTaskProjectRuntime) => void;
  source?: ProjectSource;
}

export const NewTaskProjectSelector = observer(
  forwardRef<NewTaskProjectSelectorRef, NewTaskProjectSelectorProps>(
    (
      {
        projects,
        selectedProject,
        selectedWorkspace,
        selectedRuntime,
        onSelect,
        onClear,
        onRuntimeChange,
        source = 'chatbox',
      },
      ref,
    ) => {
      useLingui();
      const [isOpen, setIsOpen] = useState(false);
      const [query, setQuery] = useState('');
      const [tooltipVisible, setTooltipVisible] = useState(false);
      const [githubConnected, setGithubConnected] = useState<boolean | null>(null);
      const [githubAccountConnected, setGithubAccountConnected] = useState(false);
      const [githubConnectedLabel, setGithubConnectedLabel] = useState('');
      const [, setGithubStatus] = useState<GitHubStatusPayload | null>(null);
      const [githubRepos, setGithubRepos] = useState<GitHubRepo[]>([]);
      const [reposLoading, setReposLoading] = useState(false);
      const [isFetchingMore, setIsFetchingMore] = useState(false);
      const [branchSelectionRepo, setBranchSelectionRepo] = useState<GitHubRepo | null>(null);
      const [branches, setBranches] = useState<{ name: string; protected?: boolean }[]>([]);
      const [branchesLoading, setBranchesLoading] = useState(false);
      const [branchQuery, setBranchQuery] = useState('');
      const [showUrlImport, setShowUrlImport] = useState(false);
      const [urlInput, setUrlInput] = useState('');
      const [urlImportLoading, setUrlImportLoading] = useState(false);
      const [urlImportError, setUrlImportError] = useState<string | null>(null);
      const [webProjectTab, setWebProjectTab] = useState<ProjectListTab>('recent');
      const [showGitHubDisconnectConfirm, setShowGitHubDisconnectConfirm] = useState(false);
      const [disconnectingGitHub, setDisconnectingGitHub] = useState(false);
      const repoFetchSeq = useRef(0);
      const lastFetchedAt = useRef(0);
      const branchFetchSeq = useRef(0);

      const containerReady = true;
      const shouldShowGitHubImport = false;
      const deckIntegrationBaseUrl = resolveIntegrationBaseUrl(
        appController.settings?.internal?.stage,
        typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
      );

      const getGitHubEndpoint = useCallback((path: string) => `/github${path}`, []);

      const getIntegrationHeaders = useCallback(
        (): Record<string, string> => withNgrokBypassHeader(deckIntegrationBaseUrl, {}),
        [deckIntegrationBaseUrl],
      );

      const getIntegrationFetchInit = useCallback(
        (extra?: RequestInit): RequestInit => ({
          credentials: 'include',
          headers: getIntegrationHeaders(),
          ...extra,
        }),
        [getIntegrationHeaders],
      );

      const handleOpenChange = (open: boolean) => {
        setIsOpen(open);
        if (!open) {
          branchFetchSeq.current += 1;
          setBranchSelectionRepo(null);
          setBranchQuery('');
          setShowUrlImport(false);
          setUrlInput('');
          setUrlImportError(null);
        }
        if (open && source) {
          logProjectSelectorOpen(source);
        }
      };

      useImperativeHandle(ref, () => ({
        open: () => setIsOpen(true),
        showTooltipMessage: () => setTooltipVisible(true),
      }));

      const workspaceItems = useMemo(() => {
        const items: WorkspaceSearchItem[] = [];
        for (const project of projects) {
          const workspaces = project.visibleWorkspaces.filter(w => !w.isVirtual);
          const hasMultiple = workspaces.length > 1;
          for (const workspace of workspaces) {
            items.push({
              id: workspaceSearchItemId(workspace),
              project,
              workspace,
              displayName: hasMultiple ? `${project.name} · ${workspace.name}` : project.name,
              searchHighlights: [],
            });
          }
        }
        return items;
      }, [projects]);

      const filteredItems = useMemo(() => {
        const runtimeItems = filterProjectItemsByRuntime(workspaceItems, selectedRuntime);
        if (!query.trim()) {
          return runtimeItems.map(item => ({ ...item, searchHighlights: [] }));
        }

        const results = fuzzysort.go(query, runtimeItems, {
          key: item => item.displayName,
          threshold: -10000,
        });

        return results.map(result => ({
          ...result.obj,
          searchHighlights: result.indexes
            ? result.indexes.map(index => [index, index + 1] as [number, number])
            : [],
        }));
      }, [query, selectedRuntime, workspaceItems]);

      const handleQuery = (q: string) => {
        setQuery(q);
      };

      const fetchGitHubRepos = useCallback(async () => {
        const fetchSeq = ++repoFetchSeq.current;
        try {
          setReposLoading(true);
          setIsFetchingMore(false);
          setGithubRepos([]);
          let page = 1;
          while (true) {
            const response = await fetch(
              `${deckIntegrationBaseUrl}${getGitHubEndpoint('/repos')}?per_page=${PER_PAGE}&page=${page}`,
              getIntegrationFetchInit(),
            );
            if (fetchSeq !== repoFetchSeq.current) return;
            if (!response.ok) {
              if (page === 1) setGithubRepos([]);
              return;
            }
            const repos = unwrapData<GitHubRepo[]>(await response.json()) ?? [];
            setGithubRepos(previous => (page === 1 ? repos : [...previous, ...repos]));
            if (page === 1) setReposLoading(false);
            if (repos.length < PER_PAGE) break;
            setIsFetchingMore(true);
            page += 1;
          }
        } catch {
          if (fetchSeq === repoFetchSeq.current) setGithubRepos([]);
        } finally {
          if (fetchSeq === repoFetchSeq.current) {
            setReposLoading(false);
            setIsFetchingMore(false);
            lastFetchedAt.current = Date.now();
          }
        }
      }, [deckIntegrationBaseUrl, getGitHubEndpoint, getIntegrationHeaders]);

      const checkGitHub = useCallback(async () => {
          setGithubConnected(false);
          setGithubAccountConnected(false);
          setGithubConnectedLabel('');
          setGithubStatus(null);
          setGithubRepos([]);
          return false;
        try {
          const personalResponse = await fetch(
            `${deckIntegrationBaseUrl}/github/status`,
            getIntegrationFetchInit(),
          );
          let accountConnected = false;
          let personalInstallationConnected = false;
          let personalConnectedLabel = '';
          let personalStatus: GitHubStatusPayload | null = null;
          if (personalResponse.ok) {
            const payload = unwrapData<GitHubStatusPayload>(await personalResponse.json());
            personalStatus = payload ?? null;
            accountConnected = !!payload?.account_connected;
            personalInstallationConnected = !!payload?.installation_connected;
            personalConnectedLabel =
              payload?.github_login || payload?.installation_owner_login || '';
          }
          setGithubAccountConnected(accountConnected);

          setGithubConnected(personalInstallationConnected);
          setGithubStatus(personalInstallationConnected ? personalStatus : null);
          setGithubConnectedLabel(personalInstallationConnected ? personalConnectedLabel : '');
          if (personalInstallationConnected) void fetchGitHubRepos();
          else setGithubRepos([]);
          return personalInstallationConnected;
        } catch {
          setGithubConnected(false);
          setGithubAccountConnected(false);
          setGithubConnectedLabel('');
          setGithubStatus(null);
          setGithubRepos([]);
          return false;
        }
      }, [
        containerReady,
        deckIntegrationBaseUrl,
        fetchGitHubRepos,
        getIntegrationFetchInit,
        shouldShowGitHubImport,
      ]);

      useEffect(() => {
        void checkGitHub();
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'github_oauth_success') void checkGitHub();
        };
        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
      }, [checkGitHub]);

      useEffect(() => {
        if (selectedProject) onRuntimeChange(projectRuntimeLocation(selectedProject));
      }, [onRuntimeChange, selectedProject]);

      useEffect(() => {
        const runtime = normalizeProjectRuntime(selectedRuntime);
        if (runtime === selectedRuntime) return;
        onRuntimeChange(runtime);
        if (shouldClearSelectedProjectOnRuntimeChange(selectedProject, runtime)) {
          onClear();
        }
      }, [onClear, onRuntimeChange, selectedProject, selectedRuntime]);

      useEffect(() => {
        return;
        if (Date.now() - lastFetchedAt.current > 1000) void fetchGitHubRepos();
      }, [fetchGitHubRepos, githubConnected, isOpen, shouldShowGitHubImport]);

      const handleSelect = (item: WorkspaceSearchItem) => {
        logProjectOpen(source, item.displayName);
        onRuntimeChange(projectRuntimeLocation(item.project));
        onSelect(item.project, item.workspace);
        setIsOpen(false);
        setTooltipVisible(false);
      };

      const handleClear = (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        setTooltipVisible(false);
        onClear();
      };

      const addImportedProject = async (params: {
        repo: GitHubRepo;
        branch?: string;
        repoUrl?: string;
      }) => {
        const repoUrl =
          params.repoUrl ||
          params.repo.clone_url ||
          `https://github.com/${params.repo.full_name}.git`;

        // Correlation id ties the SSE progress stream to this clone.
        // Only meaningful in web mode (desktop runs git locally via IPC and
        // has no SSE endpoint); the helper degrades to a no-op there.
        const cloneId = undefined;
        if (cloneId) startClone(cloneId, params.repo.full_name);

        const handleEvent = (event: CloneProgressEvent): void => {
          if (cloneId) applyCloneEvent(cloneId, event);
          if (event.type === 'error') {
            toastController.error({
              title: t`Failed to import ${params.repo.full_name}`,
              description: event.message,
            });
          }
        };

        try {
          const project = await ipcService.projects.createFromGitRepository({
            name: params.repo.name,
            repoUrl,
            userId: (await ipcService.user.getLocalProfile()).id,
            branch: params.branch,
            provider: 'github',
            repoFullName: params.repo.full_name,
            repoId: params.repo.id,
            cloneId,
          });
          let projectModel = appController.projectByIdMap.get(project.id);
          if (!projectModel) {
            await appController.getAllProjects();
            projectModel = appController.projectByIdMap.get(project.id);
          }
          const workspace = projectModel?.activeWorkspace;
          if (projectModel && workspace) {
            onSelect(projectModel, workspace);
          }
        } catch (err) {
          // Surface a fallback error in case the SSE error event didn't arrive
          // (e.g. mutation threw before clone even started).
          if (cloneId) {
            applyCloneEvent(cloneId, {
              type: 'error',
              message: err instanceof Error ? err.message : String(err),
            });
          }
          throw err;
        } finally {

          // The store auto-prunes done/error states on a timer; clean up here
          // only if the mutation resolved without an emitted terminal event.
          if (cloneId) {
            setTimeout(() => finishClone(cloneId), 1500);
          }
        }
      };

      const handleConnectGitHub = async () => {
        const popup = window.open(
          `${deckIntegrationBaseUrl}/github/oauth/loading?provider=${encodeURIComponent('GitHub')}`,
          'github-oauth-popup',
          'popup=yes,width=960,height=720,resizable=yes,scrollbars=yes',
        );
        try {
          let mode = 'account';
          if (githubAccountConnected) {
            const connected = await checkGitHub();
            if (connected) {
              popup?.close();
              return;
            }
            mode = 'installation';
          }
          const response = await fetch(
            `${deckIntegrationBaseUrl}/github/oauth/initiate?mode=${mode}`,
            getIntegrationFetchInit({ method: 'POST' }),
          );
          if (!response.ok) throw new Error(await response.text());
          const payload = unwrapData<{ oauth_url?: string }>(await response.json());
          if (!payload?.oauth_url) throw new Error('Missing GitHub OAuth URL');
          if (popup && !popup.closed) {
            popup.location.href = payload.oauth_url;
          } else {
            window.open(payload.oauth_url, 'github-oauth-popup', 'width=960,height=720');
          }
        } catch (error) {
          popup?.close();
          toastController.error({ title: t`Failed to connect GitHub`, error });
        }
      };

      const handleManageGitHub = async () => {
        const popup = window.open(
          `${deckIntegrationBaseUrl}/github/oauth/loading?provider=${encodeURIComponent('GitHub')}`,
          'github-oauth-popup',
          'popup=yes,width=960,height=720,resizable=yes,scrollbars=yes',
        );
        try {
          const response = await fetch(
            `${deckIntegrationBaseUrl}/github/oauth/initiate?mode=installation&purpose=manage`,
            getIntegrationFetchInit({ method: 'POST' }),
          );
          if (!response.ok) throw new Error(await response.text());
          const payload = unwrapData<{ oauth_url?: string }>(await response.json());
          if (!payload?.oauth_url) throw new Error('Missing GitHub OAuth URL');
          if (popup && !popup.closed) {
            popup.location.href = payload.oauth_url;
          } else {
            window.open(payload.oauth_url, 'github-oauth-popup', 'width=960,height=720');
          }
        } catch (error) {
          popup?.close();
          toastController.error({ title: t`Failed to open GitHub settings`, error });
        }
      };

      const handleDisconnectGitHub = async () => {
        setDisconnectingGitHub(true);
        try {
          await fetch(`${deckIntegrationBaseUrl}${getGitHubEndpoint('/disconnect')}`, {
            method: 'POST',
            ...getIntegrationFetchInit(),
          });
          setGithubConnected(false);
          setGithubAccountConnected(false);
          setGithubConnectedLabel('');
          setGithubStatus(null);
          setGithubRepos([]);
          setWebProjectTab('recent');
        } catch {
          // ignore error
        } finally {
          setDisconnectingGitHub(false);
          setShowGitHubDisconnectConfirm(false);
        }
      };

      const handleSelectGitHubRepo = async (repo: GitHubRepo) => {
        const fetchSeq = ++branchFetchSeq.current;
        setBranchSelectionRepo(repo);
        setBranchQuery('');
        setBranches([]);
        setBranchesLoading(true);
        try {
          // GitHub returns branches alphabetically with `per_page` capped at 100.
          // Loop pages until the API yields fewer than `per_page` to make sure
          // long-tail branches (e.g. `main` in a repo with hundreds of branches)
          // are reachable from the local search box.
          let page = 1;
          const aggregated: { name: string; protected?: boolean }[] = [];
          while (true) {
            const endpoint = getGitHubEndpoint(
              `/branches?repo=${encodeURIComponent(repo.full_name)}&per_page=${PER_PAGE}&page=${page}`,
            );
            const response = await fetch(`${deckIntegrationBaseUrl}${endpoint}`,
              getIntegrationFetchInit(),
            );
            if (fetchSeq !== branchFetchSeq.current) return;
            if (!response.ok) throw new Error(await response.text());
            const pageBranches = unwrapData<{ name: string; protected?: boolean }[]>(
              await response.json(),
            ) ?? [];
            aggregated.push(...pageBranches);
            setBranches([...aggregated]);
            if (pageBranches.length < PER_PAGE) break;
            page += 1;
          }
        } catch {
          if (fetchSeq !== branchFetchSeq.current) return;
          setBranches(repo.default_branch ? [{ name: repo.default_branch }] : []);
        } finally {
          if (fetchSeq === branchFetchSeq.current) setBranchesLoading(false);
        }
      };

      const handleSelectBranch = async (branch: string) => {
        const repo = branchSelectionRepo;
        if (!repo) return;
        setBranchSelectionRepo(null);
        setIsOpen(false);
        try {
          let cloneUrl: string | undefined;
          try {
            const endpoint = getGitHubEndpoint(
              `/clone-url?repo=${encodeURIComponent(repo.full_name)}`,
            );
            const response = await fetch(`${deckIntegrationBaseUrl}${endpoint}`,
              getIntegrationFetchInit(),
            );
            if (response.ok) {
              const payload = unwrapData<{ clone_url?: string }>(await response.json());
              cloneUrl = payload?.clone_url;
            }
          } catch {
            cloneUrl = undefined;
          }
          await addImportedProject({
            repo,
            repoUrl: cloneUrl,
            branch: branch !== repo.default_branch ? branch : undefined,
          });
          toastController.success({ title: t`Project imported` });
        } catch (error) {
          toastController.error({ title: t`Failed to import GitHub repository`, error });
        }
      };

      const handleImportFromUrl = async () => {
        const parsed = parseGitHubUrl(urlInput);
        if (!parsed) {
          setUrlImportError(t`Invalid GitHub URL. Supported: https://, ssh://, git@github.com:owner/repo, github.com/owner/repo, owner/repo`);
          return;
        }
        const repoFullName = `${parsed.owner}/${parsed.repo}`;
        setUrlImportLoading(true);
        setUrlImportError(null);
        setIsOpen(false);
        try {
          await addImportedProject({
            repo: {
              id: repoFullName,
              name: parsed.repo,
              full_name: repoFullName,
              clone_url: `https://github.com/${repoFullName}.git`,
            },
            repoUrl: `https://github.com/${repoFullName}.git`,
          });
          toastController.success({ title: t`Project imported` });
        } catch (error) {
          toastController.error({ title: t`Import failed`, error });
        } finally {
          setUrlImportLoading(false);
          setUrlInput('');
          setShowUrlImport(false);
        }
      };

      const handleOpenProject = async () => {
        logProjectNew(source);
        setIsOpen(false);
        const result = await appController.addProject();
        if (!result) return;
        let project: ProjectModel | undefined;
        if (Array.isArray(result)) {
          project = result[0];
        } else if ('id' in result) {
          project = result;
        }
        if (project) {
          const ws = project.activeWorkspace;
          if (ws) onSelect(project, ws);
        }
      };

      const handleCreateLocalProject = () => {
        logProjectNew(source);
        setIsOpen(false);
        appViewModel.openCreateProject('local', project => {
          const workspace = project?.activeWorkspace;
          if (project && workspace) onSelect(project, workspace);
        });
      };

      const handleCreateWebProject = () => {
        logProjectNew(source);
        setIsOpen(false);
        appViewModel.openCreateProject('local', project => {
          const workspace = project?.activeWorkspace;
          if (project && workspace) onSelect(project, workspace);
        });
      };

      const repoItems = useMemo(
        () => githubRepos.map(repo => ({ id: `repo-${repo.id}`, kind: 'repo' as const, repo })),
        [githubRepos],
      );

      const filteredRepos = useMemo(() => {
        if (!query.trim()) return repoItems;
        const normalizedQuery = query.toLowerCase();
        return repoItems.filter(
          ({ repo }) =>
            repo.name.toLowerCase().includes(normalizedQuery) ||
            repo.full_name.toLowerCase().includes(normalizedQuery) ||
            repo.language?.toLowerCase().includes(normalizedQuery),
        );
      }, [query, repoItems]);

      const selectorItems = useMemo(() => {
        const items: SelectorListItem[] = [];

        return items;
      }, [filteredRepos, githubConnected, githubRepos.length, shouldShowGitHubImport]);

      const triggerDisplayName = selectedWorkspace
        ? (() => {
            const hasMultiple = selectedProject
              ? selectedProject.visibleWorkspaces.filter(w => !w.isVirtual).length > 1
              : false;
            return hasMultiple
              ? `${selectedProject?.name} · ${selectedWorkspace.name}`
              : selectedProject?.name;
          })()
        : undefined;

      const renderWebHeader = () => (
        <div className='flex flex-col'>
          <div className='box-border flex h-[42px] items-center gap-[10px] border-b border-black-clear-4-v2 px-3'>
            <SearchIcon size={14} className='shrink-0 text-black-clear-45-v2' />
            <input
              value={query}
              autoFocus
              onChange={event => handleQuery(event.target.value)}
              placeholder={t`Search projects`}
              className='bare-input flex-1 text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-45-v2'
            />
          </div>
          <div className='flex flex-col gap-[2px] border-b-[0.5px] border-black-clear-6-v2 p-[6px]'>
            <button
              type='button'
              onClick={handleCreateWebProject}
              className='flex h-[30px] w-full cursor-pointer items-center gap-2 rounded-[4px] p-[6px] text-left text-[12px] font-medium leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2'
            >
              <Folder3Icon size={14} className='shrink-0' />
              <span>
                <Trans>New project</Trans>
              </span>
            </button>
            {githubConnected ? (
              <div className='group flex h-[30px] w-full items-center gap-2 rounded-[4px] p-[6px] text-[12px] font-medium leading-[18px] text-black-clear-85-v2'>
                <GitHubMark className='size-[14px] shrink-0 text-black-clear-85-v2' />
                <span className='min-w-0 flex-1 truncate'>
                  {githubConnectedLabel ? (
                    `GitHub: ${githubConnectedLabel}`
                  ) : (
                    <Trans>GitHub connected</Trans>
                  )}
                </span>
                <button
                  type='button'
                  aria-label={t`Disconnect GitHub`}
                  onClick={event => {
                    event.stopPropagation();
                    setShowGitHubDisconnectConfirm(true);
                  }}
                  className='hidden h-4 w-4 shrink-0 items-center justify-center rounded-[3px] p-0.5 text-black-clear-45-v2 hover:bg-black-clear-4-v2 group-hover:flex'
                >
                  <Trash2 size={12} />
                </button>
                <button
                  type='button'
                  aria-label={t`Manage in GitHub`}
                  onClick={event => {
                    event.stopPropagation();
                    void handleManageGitHub();
                  }}
                  className='flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] p-0.5 text-black-clear-45-v2 hover:bg-black-clear-4-v2'
                >
                  <ExpandLargeWindowIcon size={12} />
                </button>
              </div>
            ) : (
              <button
                type='button'
                onClick={handleConnectGitHub}
                className='flex h-[30px] w-full cursor-pointer items-center gap-2 rounded-[4px] p-[6px] text-left text-[12px] font-medium leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2'
              >
                <GitHubMark className='size-[14px] shrink-0 text-black-clear-85-v2' />
                <span className='min-w-0 flex-1'>
                  <Trans>Connect GitHub</Trans>
                </span>
                <ExpandLargeWindowIcon size={12} className='shrink-0 text-black-clear-45-v2' />
              </button>
            )}
          </div>

        </div>
      );

      const renderWebProjectList = () => {
        const showRecent = webProjectTab === 'recent';
        const listItems = showRecent ? filteredItems : [];
        return (
          <div className='flex h-[188px] flex-col items-center border-b-[0.5px] border-black-clear-6-v2'>
            <div className='flex h-10 w-full items-center px-3 py-2'>
              <div className='flex h-6 flex-1 items-center rounded-[4px] border-[0.5px] border-black-clear-6-v2 bg-black-clear-4-v2 p-[2px]'>
                <button
                  type='button'
                  onClick={() => setWebProjectTab('recent')}
                  className={`flex h-5 flex-1 items-center justify-center rounded-[2px] px-[6px] text-[11px] font-normal leading-4 text-black-clear-85-v2 ${
                    showRecent ? 'bg-black-clear-10-v2 shadow-[0px_2px_4px_rgba(0,0,0,0.1)]' : ''
                  }`}
                >
                  <Trans>Recent projects</Trans>
                </button>
                <button
                  type='button'
                  onClick={() => setWebProjectTab('github')}
                  className={`flex h-5 flex-1 items-center justify-center rounded-[2px] px-[6px] text-[11px] font-normal leading-4 text-black-clear-85-v2 ${
                    !showRecent ? 'bg-black-clear-10-v2 shadow-[0px_2px_4px_rgba(0,0,0,0.1)]' : ''
                  }`}
                >
                  <Trans>GitHub repo</Trans>
                </button>
              </div>
            </div>
            <div className='flex w-[268px] flex-col gap-[2px] overflow-y-auto pb-[6px]'>
              {showRecent ? (
                listItems.length > 0 ? (
                  listItems.map(item => {
                    const isSelected = isWorkspaceSearchItemSelected(
                      item,
                      selectedProject,
                      selectedWorkspace,
                    );
                    const hasMultiple =
                      item.project.visibleWorkspaces.filter(workspace => !workspace.isVirtual)
                        .length > 1;
                    return (
                      <button
                        key={item.id}
                        type='button'
                        onClick={() => handleSelect(item)}
                        className='flex h-12 w-full items-start gap-2 rounded-[4px] p-[6px] text-left hover:bg-black-clear-4-v2'
                      >
                        <div className='flex h-5 w-4 shrink-0 items-center py-[2px]'>
                          {item.workspace.type === 'base' ? (
                            <Folder2Icon size={14} className='text-black-clear-85-v2' />
                          ) : (
                            <Document3Icon size={16} className='text-black-clear-85-v2' />
                          )}
                        </div>
                        <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                          {hasMultiple ? (
                            <div className='flex min-w-0 items-center gap-1 text-[12px] leading-[18px]'>
                              <span className='truncate font-medium text-black-clear-85-v2'>
                                {renderHighlightedText(
                                  item.workspace.name,
                                  item.searchHighlights,
                                )}
                              </span>
                              <span className='truncate text-black-clear-35-v2'>
                                {item.project.name}
                              </span>
                            </div>
                          ) : (
                            <div className='truncate text-[12px] font-medium leading-[18px] text-black-clear-85-v2'>
                              {renderHighlightedText(item.displayName, item.searchHighlights)}
                            </div>
                          )}
                          <div className='truncate text-[11px] leading-4 text-black-clear-45-v2'>
                            {item.workspace.path}
                          </div>
                        </div>
                        {isSelected && (
                          <span className='flex h-[18px] w-[14px] shrink-0 items-center justify-center text-black-clear-85-v2'>
                            <CheckIcon size={14} />
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <div className='px-[6px] py-2 text-[11px] leading-4 text-black-clear-35-v2'>
                    {query.trim() ? <Trans>No projects</Trans> : <Trans>No recent projects</Trans>}
                  </div>
                )
              ) : selectorItems.length > 0 ? (
                selectorItems.map(item => (
                  <button
                    key={item.id}
                    type='button'
                    onClick={() => void handleSelectGitHubRepo(item.repo)}
                    className='flex h-12 w-full items-start gap-2 rounded-[4px] p-[6px] text-left hover:bg-black-clear-4-v2'
                  >
                    <GitHubMark className='mt-[2px] size-4 shrink-0 text-black-clear-85-v2' />
                    <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                      <div className='truncate text-[12px] font-medium leading-[18px] text-black-clear-85-v2'>
                        {item.repo.name}
                      </div>
                      <div className='truncate text-[11px] leading-4 text-black-clear-45-v2'>
                        {item.repo.full_name}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className='px-[6px] py-2 text-[11px] leading-4 text-black-clear-35-v2'>
                  {reposLoading ? (
                    <Trans>Loading GitHub repositories…</Trans>
                  ) : githubConnected ? (
                    <Trans>No GitHub repositories</Trans>
                  ) : (
                    <Trans>Connect GitHub to import repositories.</Trans>
                  )}
                </div>
              )}
              {isFetchingMore && (
                <div className='px-[6px] py-2 text-[11px] text-black-clear-35-v2'>
                  <Trans>Loading more repositories…</Trans>
                </div>
              )}
            </div>
          </div>
        );
      };

      const sortedBranches = useMemo(() => {
        if (!branchSelectionRepo) return [];
        const normalizedBranchQuery = branchQuery.toLowerCase().trim();
        const filteredBranches = normalizedBranchQuery
          ? branches.filter(branch => branch.name.toLowerCase().includes(normalizedBranchQuery))
          : branches;
        return [...filteredBranches].sort((left, right) => {
          if (left.name === branchSelectionRepo.default_branch) return -1;
          if (right.name === branchSelectionRepo.default_branch) return 1;
          return left.name.localeCompare(right.name);
        });
      }, [branchQuery, branchSelectionRepo, branches]);

      const renderBranchSelectorContent = () => {
        if (!branchSelectionRepo) return null;

        return (
          <div className='flex w-full flex-col items-start gap-1'>
            <div className='flex h-6 w-full items-center gap-1 px-[6px] py-1'>
              <button
                type='button'
                onClick={() => {
                  branchFetchSeq.current += 1;
                  setBranchSelectionRepo(null);
                  setBranchQuery('');
                  setBranchesLoading(false);
                }}
                className='flex size-[14px] shrink-0 items-center justify-center text-black-clear-45-v2'
              >
                <BackIcon size={14} />
              </button>
              <span className='min-w-0 flex-1 truncate text-[11px] font-normal leading-4 text-black-clear-45-v2'>
                {branchSelectionRepo.name}
              </span>
            </div>
            <div className='flex h-6 w-full items-center gap-1 rounded-[4px] border border-black-clear-4-v2 px-2 py-[3px]'>
              <SearchIcon size={12} className='shrink-0 text-black-clear-65-v2' />
              <input
                type='text'
                placeholder={t`Search`}
                value={branchQuery}
                onChange={event => setBranchQuery(event.target.value)}
                className='bare-input min-w-0 flex-1 text-[12px] font-normal leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-25-v2'
                autoFocus
              />
            </div>
            <div className='flex max-h-[200px] w-full flex-col gap-[2px] overflow-y-auto'>
              {branchesLoading ? (
                <div className='flex h-6 items-center px-[6px] py-[3px] text-[11px] leading-4 text-black-clear-35-v2'>
                  <Trans>Loading branches…</Trans>
                </div>
              ) : sortedBranches.length === 0 ? (
                <div className='flex h-6 items-center px-[6px] py-[3px] text-[11px] leading-4 text-black-clear-35-v2'>
                  <Trans>No branches</Trans>
                </div>
              ) : (
                sortedBranches.map(branch => (
                  <button
                    key={branch.name}
                    type='button'
                    onClick={() => void handleSelectBranch(branch.name)}
                    className='flex h-6 w-full shrink-0 cursor-pointer items-center gap-1 rounded-[4px] px-[6px] py-[3px] text-left hover:bg-black-clear-4-v2'
                  >
                    <span className='min-w-0 flex-1 truncate text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
                      {branch.name}
                    </span>
                    {branch.name === branchSelectionRepo.default_branch && (
                      <span className='flex h-5 shrink-0 items-center justify-center rounded-[4px] bg-black-clear-4-v2 px-[6px] text-[11px] font-normal leading-4 text-black-clear-45-v2'>
                        default
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        );
      };

      const renderWebSelectorContent = () => {

        return (
        <div
          className={`flex w-[280px] flex-col overflow-hidden rounded-[6px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-0 ${
            'h-[304px]'
          }`}
        >
            {renderWebHeader()}
            {renderWebProjectList()}
          </div>
        );
      };

      const renderHeader = () => (
        <div className='flex flex-col'>

          <div className='flex flex-col gap-[2px] border-b-[0.5px] border-black-clear-6-v2 py-[6px]'>

            {(
              <>
                <div
                  onClick={handleOpenProject}
                  className='flex h-[30px] w-full cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-[12px] font-normal leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2'
                >
                  <Folder3Icon size={16} className='shrink-0 text-black-clear-65-v2' />
                  <span>
                    {<Trans>Create or open local project</Trans>}
                  </span>
                </div>

              </>
            )}

          </div>
          {filteredItems.length > 0 && (
            <div>
              <div className='px-[6px] pb-1 pt-2 text-[11px] font-normal leading-4 text-black-clear-45-v2'>
                {query.trim() ? <Trans>Projects</Trans> : <Trans>Recent Projects</Trans>}
              </div>
              <div className='flex max-h-[196px] flex-col gap-0.5 overflow-y-auto pb-[6px]'>
                {filteredItems.map(item => {
                  const isSelected = isWorkspaceSearchItemSelected(
                    item,
                    selectedProject,
                    selectedWorkspace,
                  );
                  return (
                    <div key={item.id} onClick={() => handleSelect(item)}>
                      <SelectorItem
                        active={false}
                        selected={isSelected}
                        className='!rounded-[8px] !border-0 !p-[6px] hover:!bg-black-clear-4-v2'
                      >
                        <div className='flex items-start justify-between'>
                          <div className='flex min-w-0 flex-1 items-start gap-2'>
                            <div className='flex items-center py-[2px]'>
                              {item.workspace.type === 'base' ? (
                                <Folder2Icon
                                  size={16}
                                  className='shrink-0 text-black-clear-65-v2'
                                />
                              ) : (
                                <Document3Icon
                                  size={16}
                                  className='shrink-0 text-black-clear-65-v2'
                                />
                              )}
                            </div>
                            <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                              <div className='truncate text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
                                {renderHighlightedText(item.displayName, item.searchHighlights)}
                              </div>
                              <div className='truncate text-[11px] leading-4 text-black-clear-45-v2'>
                                {item.workspace.path}
                              </div>
                            </div>
                          </div>
                        </div>
                      </SelectorItem>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );

      return (
        <div className='flex items-center gap-1'>
        <Popover
          isOpen={isOpen}
          onOpenChange={handleOpenChange}
          placement='bottom-start'
          offset={4}
          triggerScaleOnOpen={false}
          motionProps={SELECTOR_POPOVER_MOTION_PROPS}
        >
          <PopoverTrigger className='outline-none'>
            <div>
              <Tooltip
                isOpen={tooltipVisible}
                content={t`Select or create a project first`}
                placement='top'
                onOpenChange={open => {
                  if (!open) {
                    setTooltipVisible(false);
                  }
                }}
              >
                <div
                  className='group flex min-h-7 cursor-pointer items-center gap-1 rounded-[8px] pl-[5px] pr-2 text-[12px] leading-[18px] transition-colors hover:bg-background-deck-leftbutton-v2 focus-within:bg-background-deck-leftbutton-v2'
                >
                  {triggerDisplayName ? (
                    <>
                      <Tooltip
                        content={t`Clear selected project`}
                        placement='top'
                      >
                        <button
                          type='button'
                          aria-label={t`Clear selected project`}
                          className='flex size-[18px] shrink-0 items-center justify-center rounded-[4px]'
                          onClick={handleClear}
                        >
                          {selectedProject && (
                            <SelectedProjectIcon
                              project={selectedProject}
                              className='text-black-clear-65-v2 group-hover:hidden group-focus-within:hidden'
                            />
                          )}
                          <span className='hidden size-3.5 items-center justify-center rounded-[4px] bg-clear-200 text-default-600 group-hover:flex group-focus-within:flex'>
                            <ClosureIcon size={12} />
                          </span>
                        </button>
                      </Tooltip>
                      <span className='max-w-[240px] truncate text-[14px] leading-[22px] text-black-clear-65-v2'>
                        {triggerDisplayName}
                      </span>
                      <ArrowDownAIcon
                        className={`size-3.5 shrink-0 text-black-clear-65-v2 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </>
                  ) : (
                    <>
                      {(
                        <Folder2Icon size={16} className='shrink-0 text-black-clear-65-v2' />
                      )}
                      <ShinyText
                        className='shrink-0 text-[14px] leading-[22px]'
                        brightness={0.65}
                      >
                        <Trans>Select or create a project</Trans>
                      </ShinyText>
                      <ArrowDownAIcon
                        className={`size-3.5 shrink-0 text-black-clear-65-v2 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </>
                  )}
                </div>
              </Tooltip>
            </div>
          </PopoverTrigger>
          <PopoverContent className='popover-dropdown !w-[340px] !min-w-[340px] !max-w-[340px]'>
            {(
              <SearchSelector<SelectorListItem>
                searchPlaceholder={t`Search projects or repositories`}
                items={selectorItems}
                query={query}
                onQuery={handleQuery}
                onClose={() => setIsOpen(false)}
                renderItem={(item, active) => {
                  return (
                    <SelectorItem
                      active={active}
                      className={`!rounded-[8px] !border-0 !p-[6px] ${active ? '!bg-black-clear-4-v2' : ''}`}
                    >
                      <div className='flex items-center gap-2'>
                        <GitHubMark className='size-4 shrink-0 text-black-clear-45-v2' />
                        <div className='flex min-w-0 flex-1 flex-col gap-[2px]'>
                          <div className='truncate text-[12px] font-normal leading-[18px] text-black-clear-85-v2'>
                            {item.repo.name}
                          </div>
                          <div className='truncate text-[11px] leading-4 text-black-clear-45-v2'>
                            {item.repo.full_name}
                            {item.repo.language && <span className='ml-2'>· {item.repo.language}</span>}
                            {item.repo.private && <span className='ml-2'>· Private</span>}
                          </div>
                        </div>
                      </div>
                    </SelectorItem>
                  );
                }}
                renderHeader={renderHeader}
                renderFooter={() => {
                  if (reposLoading) {
                    return (
                      <div className='px-3 py-2 text-[11px] text-black-clear-35-v2'>
                        <Trans>Loading GitHub repositories…</Trans>
                      </div>
                    );
                  }
                  if (isFetchingMore) {
                    return (
                      <div className='px-3 py-2 text-[11px] text-black-clear-35-v2'>
                        <Trans>Loading more repositories…</Trans>
                      </div>
                    );
                  }

                  return null;
                }}
                emptyMessage={
                  filteredItems.length > 0 ? '' : t`No projects`
                }
                itemWrapperClassName='mx-0'
                classNames={{
                  container: 'w-full !rounded-none !border-0 !bg-transparent !shadow-none',
                  searchWrapper:
                    'relative mb-[4px] !px-0 !pb-[4px] !pt-0 after:absolute after:-right-[6px] after:bottom-0 after:-left-[6px] after:border-t-[0.5px] after:border-black-clear-6-v2 after:content-[""]',
                  inputWrapper:
                    '!h-[32px] !gap-[8px] !rounded-none !border-0 !bg-transparent !px-[6px] !py-0',
                  searchIcon: '!size-4 !text-black-clear-45-v2',
                  input: '!text-[12px] !font-normal placeholder:!text-black-clear-45-v2',
                  contentWrapper: 'max-h-[280px]',
                }}
                onSelect={item => {
                  if (item.kind === 'repo') void handleSelectGitHubRepo(item.repo);
                }}
              />
            )}
          </PopoverContent>
        </Popover>
        <ConfirmDialog
          isOpen={showGitHubDisconnectConfirm}
          onClose={() => setShowGitHubDisconnectConfirm(false)}
          title={t`Disconnect GitHub`}
          description={t`Are you sure you want to disconnect GitHub? You will lose access to GitHub repositories.`}
          confirmLabel={t`Disconnect`}
          cancelLabel={t`Cancel`}
          onConfirm={() => void handleDisconnectGitHub()}
          isLoading={disconnectingGitHub}
          closeOnConfirm={false}
        />
        </div>
      );
    },
  ),
);
