import { Cron } from 'croner';
import type { IZCodeAgentService } from '@zcode/services';
import {
  AUTOMATION_CREATE_LIMIT, AUTOMATION_CREATE_LIMIT_ERROR_CODE,
  type ZCodeAutomation as Job, type ZCodeAutomationRun as Run,
} from '@zcode/shared';
import {
  DEFAULT_GOOSE_MODEL, DEFAULT_GOOSE_THINKING_EFFORT, workspaceIdFromPath, workspacePathForId,
  type GooseAcpRuntime,
} from './praxisAcpRuntime.js';

type Methods = Pick<IZCodeAgentService,
  'listAllAutomations' | 'listAutomations' | 'createAutomation' | 'updateAutomation' |
  'deleteAutomation' | 'setAutomationEnabled' | 'restartAutomation' | 'runAutomationNow' |
  'listAutomationRuns' | 'deleteAutomationRun'>;
type Target = Parameters<Methods['listAutomations']>[0];
type Entry = { job: Job; runs: Run[]; instance: string; busy: boolean };
type Dispatch = (job: Job, active: () => boolean, started: (sessionId: string) => void) =>
  Promise<'succeeded' | 'failed' | 'stopped'>;

function requireRange(value: number, min: number, max: number) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('定时计划参数无效');
  return value;
}

export function nextTrigger(job: Pick<Job, 'scheduleRule' | 'cronExpr'>, now: number): number {
  const rule = job.scheduleRule;
  if (!rule) {
    if (job.cronExpr.trim().split(/\s+/).length !== 5) throw new Error('请设置分钟级计划');
    const next = new Cron(job.cronExpr).nextRun(new Date(now));
    if (!next) throw new Error('找不到下一次执行时间');
    return next.getTime();
  }
  const { unit, hour, minute, anchorAt, interval } = rule;
  requireRange(interval, 1, 525600);
  requireRange(hour, 0, 23);
  requireRange(minute, 0, 59);
  requireRange(anchorAt, 1, now);
  const anchor = new Date(anchorAt);
  if (unit === 'minute' || unit === 'hourly') {
    const step = interval * (unit === 'minute' ? 60000 : 3600000);
    const base = unit === 'minute' ? anchorAt : anchor.setMinutes(minute, 0, 0);
    return base + (Math.floor((now - base) / step) + 1) * step;
  }
  // Calendar intervals use local dates, including across daylight saving boundaries.
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  const candidate = new Date(now);
  candidate.setHours(hour, minute, 0, 0);
  if (+candidate <= now) candidate.setDate(candidate.getDate() + 1);
  const days = rule.monthDays?.length ? rule.monthDays : [anchor.getDate()];
  const weekdays = rule.weekdays?.length ? rule.weekdays : [1];
  const months = rule.months?.length ? rule.months : [anchor.getMonth() + 1];
  for (let i = 0; i <= 36600; i++) {
    const years = candidate.getFullYear() - anchor.getFullYear();
    const month = candidate.getMonth();
    const date = candidate.getDate();
    const weekday = candidate.getDay();
    const elapsed = day(candidate) - day(anchor);
    const week = Math.floor((elapsed + (anchor.getDay() + 6) % 7) / 7);
    if ((unit === 'daily' && elapsed % interval === 0) ||
        (unit === 'weekly' && week % interval === 0 && weekdays.includes(weekday)) ||
        (unit === 'monthly' && (years * 12 + month - anchor.getMonth()) % interval === 0 &&
          (rule.monthlyMode === 'weekday' ? date <= 7 && weekday === weekdays[0] : days.includes(date))) ||
        (unit === 'yearly' && years % interval === 0 && months.includes(month + 1) && days.includes(date))) {
      return +candidate;
    }
    candidate.setDate(date + 1);
    candidate.setHours(hour, minute, 0, 0);
  }
  throw new Error('没有有效的后续执行日期');
}

export function workspaceAutomations(runtime: GooseAcpRuntime, dispatch: Dispatch): Methods {
  const entries = new Map<string, Entry>();
  let timer: number | undefined;
  const stopped = () => runtime.lifetime?.aborted === true;
  runtime.lifetime?.addEventListener('abort', () => {
    window.clearTimeout(timer);
    entries.clear();
  }, { once: true });

  function instance(target: Target) {
    const id = workspaceIdFromPath(target.workspacePath);
    const workspace = runtime.getWorkspaces().find(ws => ws.workspaceId === id);
    if (stopped() || target.remoteSessionId || !id || (workspacePathForId(id) !== target.workspacePath && !runtime.workspaceProjects().some(p =>
        !p.deleted && p.roots[0] === target.workspacePath)) ||
        !workspace || workspace.status !== 'ready' || !workspace.activeRuntimeId) {
      throw new Error('所选工作区未就绪');
    }
    if (workspace.spec.codingAgentProvider !== 'codex-acp') {
      throw new Error('当前定时任务仅支持 Codex 工作区');
    }
    return JSON.stringify([id, workspace.createdAt, workspace.activeRuntimeId]);
  }

  const same = (job: Job, target: Target) => !target.remoteSessionId &&
    job.workspacePath === target.workspacePath && (job.workspaceIdentity ?? '') === (target.workspaceIdentity ?? '');

  function find(target: Target & { automationId: string }) {
    const entry = entries.get(target.automationId);
    if (!entry || !same(entry.job, target)) throw new Error('未找到当前工作区的定时任务');
    return entry;
  }

  function schedule(job: Job, now: number) {
    if (!job.title.trim() || !job.prompt.trim()) throw new Error('请填写任务标题和指令');
    if (new TextEncoder().encode(job.title.trim()).length > 256) throw new Error('任务标题超过 256 字节');
    if (job.endAt != null) requireRange(job.endAt, 1, Number.MAX_SAFE_INTEGER);
    if (job.maxRuns != null) requireRange(job.maxRuns, 1, Number.MAX_SAFE_INTEGER);
    const selection = job.modelSelection;
    if (selection && (selection.providerId !== 'goose' ||
        selection.options?.reasoningLevel !== DEFAULT_GOOSE_THINKING_EFFORT ||
        (selection.modelId !== DEFAULT_GOOSE_MODEL && !runtime.canSelectModel(job.workspacePath, selection.modelId)))) {
      throw new Error('当前工作区不支持所选模型');
    }
    const next = nextTrigger(job, now);
    if (job.endAt != null && next > job.endAt) throw new Error('计划已超过结束时间');
    job.nextRunAt = job.enabled ? next : undefined;
    job.updatedAt = now;
  }

  function arm() {
    window.clearTimeout(timer);
    let next = Infinity;
    for (const { job } of entries.values()) {
      if (job.enabled && job.nextRunAt) next = Math.min(next, job.nextRunAt);
    }
    if (!Number.isFinite(next) || stopped()) return;
    timer = window.setTimeout(() => {
      const now = Date.now();
      for (const entry of entries.values()) {
        const due = entry.job.nextRunAt;
        if (entry.job.enabled && due && due <= now) void launch(entry, due);
      }
      arm();
    }, Math.min(2147483647, Math.max(0, next - Date.now())));
  }

  function pause(job: Job, status: Job['lifecycleStatus']) {
    job.enabled = false;
    job.lifecycleStatus = status;
    job.nextRunAt = undefined;
    job.updatedAt = Date.now();
  }

  async function launch(entry: Entry, due?: number) {
    const { job, runs } = entry;
    const now = Date.now();
    const run: Run = {
      runId: job.automationId + ':' + (due ?? 'manual:' + crypto.randomUUID()),
      automationId: job.automationId, workspaceKey: job.workspaceKey, scheduledAt: due,
      trigger: due ? 'schedule' : 'manual', modelSelection: job.modelSelection,
      dispatchStatus: 'claimed', attempts: 1, createdAt: now, updatedAt: now,
    };
    runs.unshift(run);
    if (runs.length > 100) runs.pop();
    if (due) {
      if (entry.busy || now - due > 60000 || (job.endAt != null && now > job.endAt)) {
        run.dispatchStatus = 'skipped';
        run.error = entry.busy ? '上次任务尚未结束' : '已错过计划时间';
      } else {
        job.runCount++;
      }
      if ((!job.recurring && job.maxRuns == null) || (job.maxRuns != null && job.runCount >= job.maxRuns)) {
        pause(job, 'completed');
      } else {
        try {
          job.nextRunAt = nextTrigger(job, now);
          if (job.endAt != null && job.nextRunAt > job.endAt) pause(job, 'completed');
        } catch { pause(job, 'failed'); }
      }
      if (run.dispatchStatus === 'skipped') return;
    }
    entry.busy = true;
    job.dispatchStatus = 'claimed';
    job.lastRunAt = job.updatedAt = now;
    job.lastError = undefined;
    job.dispatchAttempts++;
    const paused = () => due != null && job.lifecycleStatus === 'paused' && !run.sessionId;
    const active = () => !paused() && !stopped() && entries.get(job.automationId) === entry && instance(job) === entry.instance;
    try {
      if (!active()) throw new Error('工作区已变更');
      run.outcome = await dispatch(structuredClone(job), active, id => {
        run.sessionId = id;
        run.outcome = 'running';
        run.dispatchStatus = job.dispatchStatus = 'dispatched';
      });
      if (run.outcome === 'failed') throw new Error('任务执行失败');
    } catch {
      if (paused()) {
        run.dispatchStatus = 'skipped'; job.dispatchStatus = 'idle';
        run.error = '计划已暂停';
        job.runCount--;
        return;
      }
      run.outcome = 'failed';
      if (!run.sessionId) run.dispatchStatus = job.dispatchStatus = 'failed_to_dispatch';
      job.lastError = run.error = run.sessionId ? '请打开任务查看运行错误' : '工作区或模型不可用，请重新检查计划';
      pause(job, 'failed');
    } finally {
      entry.busy = false;
      job.updatedAt = run.updatedAt = Date.now();
      arm();
    }
  }

  function enable(entry: Entry, restart: boolean) {
    if (entry.busy || instance(entry.job) !== entry.instance) throw new Error('任务运行中或工作区已变更');
    const next = { ...entry.job, enabled: true, lifecycleStatus: 'active' as const, lastError: undefined };
    if (restart) next.runCount = 0;
    schedule(next, Date.now());
    entry.job = next;
    arm();
  }

  const jobs = () => structuredClone(Array.from(entries.values(), entry => entry.job));
  return {
    listAllAutomations: async () => jobs(),
    listAutomations: async target => jobs().filter(job => same(job, target)),
    createAutomation: async input => {
      if (entries.size >= AUTOMATION_CREATE_LIMIT) throw new Error(AUTOMATION_CREATE_LIMIT_ERROR_CODE);
      const binding = instance(input);
      if ((input.mode && input.mode !== 'build') || input.relativeDelayMinutes != null ||
          (input.projectId && !runtime.workspaceProjects().some(p => p.id === input.projectId && !p.deleted && p.roots[0] === input.workspacePath))) {
        throw new Error('请使用当前工作区和企业默认权限');
      }
      const now = Date.now();
      const job: Job = {
        ...structuredClone(input), projectId: input.projectId ?? null, automationId: crypto.randomUUID(), mode: 'build', hostId: 'local',
        recurring: input.recurring ?? true, runCount: 0, enabled: true, lifecycleStatus: 'active',
        workspaceKey: input.workspaceIdentity || input.workspacePath, locationKind: 'local',
        createdAt: now, updatedAt: now, dispatchStatus: 'idle', dispatchAttempts: 0,
      };
      schedule(job, now);
      entries.set(job.automationId, { job, runs: [], instance: binding, busy: false });
      arm();
      return structuredClone(job);
    },
    updateAutomation: async input => {
      const entry = find(input);
      if (entry.busy || (input.mode && input.mode !== 'build')) throw new Error('无法修改运行中的任务或企业权限');
      const job = structuredClone(entry.job);
      if (input.title !== undefined) job.title = input.title;
      if (input.prompt !== undefined) job.prompt = input.prompt;
      if (input.cronExpr !== undefined) job.cronExpr = input.cronExpr;
      if (input.scheduleRule !== undefined) job.scheduleRule = input.scheduleRule ?? undefined;
      if (input.recurring !== undefined) job.recurring = input.recurring;
      if (input.maxRuns !== undefined) job.maxRuns = input.maxRuns ?? undefined;
      if (input.endAt !== undefined) job.endAt = input.endAt ?? undefined;
      if (input.modelSelection !== undefined) job.modelSelection = input.modelSelection ?? undefined;
      schedule(job, Date.now());
      entry.job = job;
      arm();
      return structuredClone(job);
    },
    deleteAutomation: async target => {
      const entry = find(target);
      if (entry.busy) throw new Error('请先停止正在运行的任务');
      entries.delete(target.automationId);
      arm();
    },
    setAutomationEnabled: async target => {
      const entry = find(target);
      if (target.enabled) enable(entry, false);
      else { pause(entry.job, 'paused'); arm(); }
    },
    restartAutomation: async target => enable(find(target), true),
    runAutomationNow: async target => {
      const entry = find(target);
      if (entry.busy) return { status: 'duplicate' };
      void launch(entry);
      return { status: 'queued' };
    },
    listAutomationRuns: async target => structuredClone(find(target).runs),
    deleteAutomationRun: async target => {
      const entry = find({ ...target, automationId: target.runId.split(':')[0] ?? '' });
      const index = entry.runs.findIndex(run => run.runId === target.runId);
      if (index < 0 || entry.runs[index]?.dispatchStatus === 'claimed' || entry.runs[index]?.outcome === 'running') throw new Error('无法删除该运行记录');
      entry.runs.splice(index, 1);
    },
  };
}
