import type { UserMessageBlock } from '@verdent/shared';
import { makeAutoObservable, runInAction } from 'mobx';
import { getEditableScheduleConfig } from './automationFormat';
import { AUTOMATION_PROMPT_MAX_CHARS } from './automationLimits';
import type {
  AutomationDraft,
  AutomationExecutionRecord,
  AutomationJob,
  AutomationTemplate,
} from './automationTypes';

const EXECUTION_PAGE_SIZE = 50;

export interface AutomationManagerSessionOption {
  id: string;
  name: string;
  avatar?: string;
  customAvatar?: string;
}

interface AutomationsModelDeps {
  ipc: { automations: any };
  appView: { showErrorToast: (title: string, error: unknown) => void };
  workbench: {
    openMain: (kind: 'manager-session', payload: { id: string; messageId?: number }) => void;
  };
  managerSession: {
    session?: { id: string; name: string };
    managerSessions: AutomationManagerSessionOption[];
    sendMessageToSession: (sessionId: string, content: UserMessageBlock[]) => void;
  };
}

type ModalMode = 'create' | 'edit';

export class AutomationsModel {
  view: 'list' | 'detail' = 'list';
  selectedJobId: string | null = null;
  jobs: AutomationJob[] = [];
  selectedJob: AutomationJob | null = null;
  executions: AutomationExecutionRecord[] = [];
  executionCursor: string | undefined = undefined;
  executionHasMore = false;
  executionsLoading = false;
  executionsLoadingMore = false;
  loading = false;
  saving = false;
  runningJobId: string | null = null;
  modalMode: ModalMode | null = null;
  modalJobId: string | null = null;
  modalDraft: AutomationDraft | null = null;
  deleteJobId: string | null = null;
  private executionRequestSeq = 0;

  constructor(private readonly deps: AutomationsModelDeps) {
    makeAutoObservable<AutomationsModel, 'deps'>(this, { deps: false });
  }

  get managerSessions() {
    return this.deps.managerSession.managerSessions;
  }

  get defaultManagerSessionId(): string {
    return this.deps.managerSession.session?.id ?? this.managerSessions[0]?.id ?? '';
  }

  getManagerSession(managerSessionId: string): AutomationManagerSessionOption | undefined {
    return this.managerSessions.find(session => session.id === managerSessionId);
  }

  getManagerName(managerSessionId: string): string {
    return this.getManagerSession(managerSessionId)?.name ?? 'Unknown agent';
  }

  get promptLength(): number {
    return this.modalDraft?.prompt.length ?? 0;
  }

  get promptTooLong(): boolean {
    return this.promptLength > AUTOMATION_PROMPT_MAX_CHARS;
  }

  get customScheduleNeedsManager(): boolean {
    return this.modalDraft?.schedule_config.kind === 'custom';
  }

  get saveButtonLabel(): 'create' | 'save' | 'manager-create' | 'manager-modify' {
    if (!this.customScheduleNeedsManager) return this.modalMode === 'create' ? 'create' : 'save';
    return this.modalMode === 'create' ? 'manager-create' : 'manager-modify';
  }

  get modalSaveDisabled(): boolean {
    const draft = this.modalDraft;
    return !draft || !draft.manager_session_id || !draft.prompt.trim() || this.promptTooLong || this.saving;
  }

  async load(): Promise<void> {
    this.loading = true;
    try {
      const jobs = await this.deps.ipc.automations.list();
      runInAction(() => {
        this.jobs = jobs;
      });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  async refresh(): Promise<void> {
    await this.load();
    if (this.view !== 'detail' || !this.selectedJobId) return;
    if (!this.jobs.some(job => job.job_id === this.selectedJobId)) {
      this.backToList();
      return;
    }
    await this.openDetail(this.selectedJobId);
  }

  async openDetail(jobId: string): Promise<void> {
    const requestSeq = ++this.executionRequestSeq;
    this.view = 'detail';
    this.selectedJobId = jobId;
    this.selectedJob = null;
    this.executions = [];
    this.executionCursor = undefined;
    this.executionHasMore = false;
    this.executionsLoading = true;
    this.executionsLoadingMore = false;

    try {
      const [job, executionPage] = await Promise.all([
        this.deps.ipc.automations.get(jobId),
        this.deps.ipc.automations.listExecutions(jobId, { limit: EXECUTION_PAGE_SIZE }),
      ]);
      runInAction(() => {
        if (requestSeq !== this.executionRequestSeq || this.selectedJobId !== jobId) return;
        this.selectedJob = job;
        this.executions = executionPage.records;
        this.executionCursor = executionPage.next_cursor;
        this.executionHasMore = executionPage.has_more;
      });
    } catch (error) {
      this.deps.appView.showErrorToast('Failed to load execution history', error);
    } finally {
      runInAction(() => {
        if (requestSeq === this.executionRequestSeq && this.selectedJobId === jobId) {
          this.executionsLoading = false;
        }
      });
    }
  }

  async loadMoreExecutions(): Promise<void> {
    const jobId = this.selectedJobId;
    if (!jobId || !this.executionHasMore || this.executionsLoading || this.executionsLoadingMore) return;
    const before = this.executionCursor ?? this.executions.at(-1)?.slot_at;
    if (!before) return;

    this.executionsLoadingMore = true;
    const requestSeq = this.executionRequestSeq;
    try {
      const page = await this.deps.ipc.automations.listExecutions(jobId, {
        limit: EXECUTION_PAGE_SIZE,
        before,
      });
      runInAction(() => {
        if (requestSeq !== this.executionRequestSeq || this.selectedJobId !== jobId) return;
        const records = page.records as AutomationExecutionRecord[];
        const seen = new Set(this.executions.map(record => record.execution_id));
        this.executions = [...this.executions, ...records.filter(record => !seen.has(record.execution_id))];
        this.executionCursor = page.next_cursor;
        this.executionHasMore = page.has_more;
      });
    } catch (error) {
      this.deps.appView.showErrorToast('Failed to load execution history', error);
    } finally {
      runInAction(() => {
        if (requestSeq === this.executionRequestSeq && this.selectedJobId === jobId) {
          this.executionsLoadingMore = false;
        }
      });
    }
  }

  backToList(): void {
    this.view = 'list';
    this.selectedJobId = null;
    this.selectedJob = null;
    this.executions = [];
    this.executionCursor = undefined;
    this.executionHasMore = false;
    this.executionsLoading = false;
    this.executionsLoadingMore = false;
    this.executionRequestSeq += 1;
  }

  openCreate(template?: AutomationTemplate): void {
    this.modalMode = 'create';
    this.modalJobId = null;
    this.modalDraft = {
      prompt: template?.prompt ?? '',
      schedule_config: template?.schedule_config ?? { kind: 'weekdays', time: '09:00' },
      manager_session_id: this.defaultManagerSessionId,
      workspace_id: '',
    };
  }

  openEdit(job: AutomationJob): void {
    this.modalMode = 'edit';
    this.modalJobId = job.job_id;
    this.modalDraft = {
      prompt: job.prompt ?? '',
      schedule_config: getEditableScheduleConfig(job),
      manager_session_id: job.group_id,
      workspace_id: typeof job.workspace_id === 'string' ? job.workspace_id : '',
    };
  }

  closeModal(): void {
    this.modalMode = null;
    this.modalJobId = null;
    this.modalDraft = null;
  }

  setDraft(patch: Partial<AutomationDraft>): void {
    if (!this.modalDraft) return;
    this.modalDraft = { ...this.modalDraft, ...patch };
  }

  applyTemplate(template: AutomationTemplate): void {
    if (!this.modalDraft) this.openCreate();
    this.setDraft({ prompt: template.prompt, schedule_config: template.schedule_config });
  }

  async saveModal(): Promise<void> {
    if (!this.modalDraft || !this.modalMode) return;
    if (this.promptTooLong) {
      this.deps.appView.showErrorToast('Failed to save scheduled task', new Error(`Prompt must be ${AUTOMATION_PROMPT_MAX_CHARS} characters or less`));
      return;
    }
    if (this.modalDraft.schedule_config.kind === 'custom') {
      this.sendScheduleToManager(this.modalDraft, this.modalJobId ?? undefined);
      this.closeModal();
      return;
    }
    this.saving = true;
    try {
      const target: { manager_session_id: string; workspace_id?: string } = {
        manager_session_id: this.modalDraft.manager_session_id,
      };
      const workspaceId = (this.modalDraft.workspace_id ?? '').trim();
      if (workspaceId) {
        target.workspace_id = workspaceId;
      }
      const input = {
        prompt: this.modalDraft.prompt,
        schedule_config: { ...this.modalDraft.schedule_config },
        target,
        created_by: 'manager_schedule' as const,
      };
      if (this.modalMode === 'create') {
        await this.deps.ipc.automations.create(input);
      } else if (this.modalJobId) {
        await this.deps.ipc.automations.update(this.modalJobId, {
          prompt: input.prompt,
          schedule_config: input.schedule_config,
          target: input.target,
        });
      }
      this.closeModal();
      await this.load();
      if (this.selectedJobId) await this.openDetail(this.selectedJobId);
    } catch (error) {
      this.deps.appView.showErrorToast('Failed to save scheduled task', error);
    } finally {
      runInAction(() => {
        this.saving = false;
      });
    }
  }

  async deleteJob(jobId: string): Promise<void> {
    await this.deps.ipc.automations.delete(jobId);
    runInAction(() => {
      this.jobs = this.jobs.filter(job => job.job_id !== jobId);
      if (this.selectedJobId === jobId) this.backToList();
      this.deleteJobId = null;
    });
  }

  async run(jobId: string): Promise<void> {
    this.runningJobId = jobId;
    try {
      await this.deps.ipc.automations.run(jobId);
      await this.load();
      if (this.selectedJobId === jobId) await this.openDetail(jobId);
    } finally {
      runInAction(() => {
        this.runningJobId = null;
      });
    }
  }

  openExecutionSession(record: AutomationExecutionRecord): void {
    const sessionId = record.message?.session_id;
    if (!sessionId) return;
    const messageId = parseMessageId(record.message?.user_message_id);
    this.deps.workbench.openMain('manager-session', messageId ? { id: sessionId, messageId } : { id: sessionId });
  }

  sendScheduleToManager(draft: AutomationDraft, jobId?: string): void {
    this.deps.workbench.openMain('manager-session', { id: draft.manager_session_id });
    this.deps.managerSession.sendMessageToSession(draft.manager_session_id, buildScheduleDraftContent(draft, jobId));
  }
}

function parseMessageId(value?: string): number | undefined {
  if (!value) return undefined;
  const messageId = Number(value);
  return Number.isSafeInteger(messageId) && messageId > 0 ? messageId : undefined;
}

function buildScheduleDraftContent(draft: AutomationDraft, jobId?: string): UserMessageBlock[] {
  const text = buildScheduleDraft(draft, jobId);
  return [{ type: 'paragraph', content: [{ type: 'command', command: 'schedule' }, { type: 'text', text: ` ${text}` }] }];
}

function buildScheduleDraft(draft: AutomationDraft, jobId?: string): string {
  const schedule = draft.schedule_config.kind === 'custom' ? draft.schedule_config.text.trim() : '';
  const prompt = draft.prompt.trim();
  if (jobId) return `Update scheduled task ${jobId}: ${schedule}\nRun: ${prompt}`;
  return `Create scheduled task: ${schedule}\nRun: ${prompt}`;
}
