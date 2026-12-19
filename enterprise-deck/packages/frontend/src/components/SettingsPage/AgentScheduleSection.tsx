import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button } from '@verdent/design';
import { Input, Select, SelectItem, Textarea } from '@verdent/design/v2';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  History,
  LoaderCircle,
  type LucideIcon,
  Pencil,
  Plus,
  Power,
  Trash2,
  XCircle,
} from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';
import { toastController } from '@/components/Toast';
import { formatSchedule } from '../AutomationsPage/automationFormat';
import type { ScheduleConfig } from '../AutomationsPage/automationTypes';

interface AgentSchedule {
  id: number;
  agent_id: number;
  name: string;
  prompt: string;
  timezone: string;
  schedule_type: string;
  schedule_cron: string;
  enabled: boolean | null;
  last_run_at: number;
  last_run_status: string;
  next_run_at: number;
  scheduler_sync_status: string;
  scheduler_sync_error?: string;
  create_time: number;
  update_time: number;
}

interface AgentScheduleRun {
  id: number;
  uuid: string;
  automation_id: number;
  status: string;
  output_summary: string;
  error_message: string;
  background_composer_id: string;
  started_at: number;
  completed_at: number;
}

interface AgentScheduleRunsResponse {
  runs?: AgentScheduleRun[];
  total?: number;
  page?: number;
  page_size?: number;
}

// Convert backend schedule to ScheduleConfig for display
function toScheduleConfig(schedule: AgentSchedule): ScheduleConfig {
  const cron = schedule.schedule_cron;
  if (!cron) return { kind: 'daily', time: '09:00' };

  const parts = cron.split(/\s+/);
  if (parts.length < 5) return { kind: 'custom', text: cron };

  const [min, hour, , , dow] = parts;
  const time = `${(hour || '0').padStart(2, '0')}:${(min || '0').padStart(2, '0')}`;

  if (dow === '*') return { kind: 'daily', time };
  if (dow === '1-5') return { kind: 'weekdays', time };

  const dayMap: Record<string, string> = {
    '0': 'sunday', '1': 'monday', '2': 'tuesday', '3': 'wednesday',
    '4': 'thursday', '5': 'friday', '6': 'saturday',
  };
  if (dayMap[dow]) return { kind: 'weekly', weekday: dayMap[dow]!, time };

  return { kind: 'cron', expr: cron };
}

// Convert ScheduleConfig to backend format
function fromScheduleConfig(config: ScheduleConfig): { schedule_type: string; schedule_cron: string } {
  switch (config.kind) {
    case 'daily':
      return { schedule_type: 'daily', schedule_cron: timeToCron(config.time) };
    case 'weekdays':
      return { schedule_type: 'weekdays', schedule_cron: weekdaysCron(config.time) };
    case 'weekly':
      return { schedule_type: 'weekly', schedule_cron: weeklyCron(config.weekday, config.time) };
    case 'custom':
      return { schedule_type: 'custom', schedule_cron: config.text };
    case 'cron':
      return { schedule_type: 'cron', schedule_cron: config.expr };
    default:
      return { schedule_type: 'daily', schedule_cron: '0 9 * * *' };
  }
}

function timeToCron(time: string): string {
  const [h, m] = time.split(':');
  return `${parseInt(m || '0', 10)} ${parseInt(h || '9', 10)} * * *`;
}

function weekdaysCron(time: string): string {
  const [h, m] = time.split(':');
  return `${parseInt(m || '0', 10)} ${parseInt(h || '9', 10)} * * 1-5`;
}

function weeklyCron(weekday: string, time: string): string {
  const dayMap: Record<string, string> = {
    monday: '1', tuesday: '2', wednesday: '3', thursday: '4',
    friday: '5', saturday: '6', sunday: '0',
  };
  const [h, m] = time.split(':');
  return `${parseInt(m || '0', 10)} ${parseInt(h || '9', 10)} * * ${dayMap[weekday] || '1'}`;
}

function getScheduleKindLabel(kind: ScheduleConfig['kind']): string {
  switch (kind) {
    case 'daily':
      return t`Daily`;
    case 'weekdays':
      return t`Weekdays`;
    case 'weekly':
      return t`Weekly`;
    case 'custom':
      return t`Custom`;
    case 'cron':
      return t`Cron`;
    default:
      return String(kind);
  }
}

function getWeekdayLabel(weekday: string): string {
  switch (weekday) {
    case 'monday':
      return t`Monday`;
    case 'tuesday':
      return t`Tuesday`;
    case 'wednesday':
      return t`Wednesday`;
    case 'thursday':
      return t`Thursday`;
    case 'friday':
      return t`Friday`;
    case 'saturday':
      return t`Saturday`;
    case 'sunday':
      return t`Sunday`;
    default:
      return weekday;
  }
}

function withScheduleKind(config: ScheduleConfig, kind: ScheduleConfig['kind']): ScheduleConfig {
  const time = 'time' in config ? config.time : '09:00';
  if (kind === 'daily') return { kind: 'daily', time };
  if (kind === 'weekdays') return { kind: 'weekdays', time };
  if (kind === 'weekly') return { kind: 'weekly', weekday: 'monday', time };
  if (kind === 'cron') return { kind: 'cron', expr: config.kind === 'cron' ? config.expr : '0 9 * * *' };
  return { kind: 'custom', text: config.kind === 'custom' ? config.text : '' };
}

function ScheduleConfigFields({
  value,
  onChange,
}: {
  value: ScheduleConfig;
  onChange: (value: ScheduleConfig) => void;
}) {
  const time = 'time' in value ? value.time : '09:00';

  return (
    <div className='grid grid-cols-2 gap-3'>
      <Select
        label={t`Trigger`}
        aria-label={t`Trigger`}
        selectedKeys={[value.kind]}
        onSelectionChange={keys => {
          const selected = Array.from(keys)[0] as ScheduleConfig['kind'] | undefined;
          if (selected) onChange(withScheduleKind(value, selected));
        }}
      >
        {(['daily', 'weekdays', 'weekly', 'custom'] as const).map(kind => (
          <SelectItem key={kind} textValue={getScheduleKindLabel(kind)}>
            {getScheduleKindLabel(kind)}
          </SelectItem>
        ))}
      </Select>

      {(value.kind === 'daily' || value.kind === 'weekdays' || value.kind === 'weekly') && (
        <Input
          type='time'
          label={t`Time`}
          value={time}
          onValueChange={nextTime => onChange({ ...value, time: nextTime } as ScheduleConfig)}
        />
      )}

      {value.kind === 'weekly' && (
        <Select
          label={t`Weekday`}
          aria-label={t`Weekday`}
          selectedKeys={[value.weekday]}
          onSelectionChange={keys => {
            const selected = Array.from(keys)[0] as string | undefined;
            if (selected) onChange({ ...value, weekday: selected as typeof value.weekday });
          }}
        >
          {(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const).map(weekday => (
            <SelectItem key={weekday} textValue={getWeekdayLabel(weekday)}>
              {getWeekdayLabel(weekday)}
            </SelectItem>
          ))}
        </Select>
      )}

      {value.kind === 'custom' && (
        <Textarea
          className='col-span-2'
          label={t`Schedule`}
          value={value.text}
          onValueChange={text => onChange({ kind: 'custom', text })}
          minRows={2}
          maxRows={3}
        />
      )}
    </div>
  );
}

function formatTimestamp(ts: number): string {
  if (!ts) return '-';
  return new Date(ts * 1000).toLocaleString();
}

function formatRunDuration(run: AgentScheduleRun): string {
  if (!run.started_at || !run.completed_at || run.completed_at < run.started_at) return '';
  const seconds = run.completed_at - run.started_at;
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)}m`;
}

function getRunStatusMeta(status: string): { label: string; className: string; icon: LucideIcon } {
  switch (status) {
    case 'AUTOMATION_RUN_STATUS_SUCCEEDED':
      return { label: t`Succeeded`, className: 'text-success-600 bg-success-100', icon: CheckCircle2 };
    case 'AUTOMATION_RUN_STATUS_FAILED':
      return { label: t`Failed`, className: 'text-danger-600 bg-danger-100', icon: XCircle };
    case 'AUTOMATION_RUN_STATUS_RUNNING':
      return { label: t`Running`, className: 'text-primary-600 bg-primary-100', icon: LoaderCircle };
    default:
      return { label: status || t`Unknown`, className: 'text-default-500 bg-default-100', icon: Clock };
  }
}

function getScheduleStatusMeta(schedule: AgentSchedule): { label: string; className: string; title?: string } {
  if (!schedule.enabled) {
    return { label: t`Paused`, className: 'bg-default-100 text-default-500' };
  }
  if (schedule.scheduler_sync_status === 'synced') {
    return { label: t`Active`, className: 'bg-success-100 text-success-700' };
  }
  if (schedule.scheduler_sync_status === 'failed') {
    return {
      label: t`Sync failed`,
      className: 'bg-danger-100 text-danger-700',
      title: schedule.scheduler_sync_error || t`Scheduler sync failed`,
    };
  }
  return {
    label: t`Syncing`,
    className: 'bg-warning-100 text-warning-700',
    title: schedule.scheduler_sync_status || undefined,
  };
}

function warnIfScheduleNotSynced(schedule: AgentSchedule) {
  if (schedule.enabled && schedule.scheduler_sync_status !== 'synced') {
    toastController.error({
      title: t`Schedule was saved but is not synced`,
      error: schedule.scheduler_sync_error || schedule.scheduler_sync_status,
    });
  }
}

interface AgentScheduleSectionProps {
  agentId: number;
  api: <T>(path: string, init?: RequestInit) => Promise<{ data?: T } | null>;
}

export const AgentScheduleSection = observer(function AgentScheduleSection({
  agentId,
  api,
}: AgentScheduleSectionProps) {
  const [schedules, setSchedules] = useState<AgentSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [runsByScheduleId, setRunsByScheduleId] = useState<Record<number, AgentScheduleRun[]>>({});
  const [runTotalsByScheduleId, setRunTotalsByScheduleId] = useState<Record<number, number>>({});
  const [loadingRunsByScheduleId, setLoadingRunsByScheduleId] = useState<Record<number, boolean>>({});
  const [editingScheduleId, setEditingScheduleId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [editScheduleConfig, setEditScheduleConfig] = useState<ScheduleConfig>({ kind: 'daily', time: '09:00' });
  const [updatingScheduleId, setUpdatingScheduleId] = useState<number | null>(null);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newScheduleConfig, setNewScheduleConfig] = useState<ScheduleConfig>({ kind: 'daily', time: '09:00' });
  const [creating, setCreating] = useState(false);

  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await api<AgentSchedule[]>(`/agents/${agentId}/schedules`);
      setSchedules(resp?.data || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [agentId, api]);

  useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  const fetchRuns = useCallback(async (scheduleId: number) => {
    setLoadingRunsByScheduleId(prev => ({ ...prev, [scheduleId]: true }));
    try {
      const resp = await api<AgentScheduleRunsResponse>(
        `/agents/${agentId}/schedules/${scheduleId}/runs?page=1&page_size=10`,
      );
      const data = resp?.data;
      setRunsByScheduleId(prev => ({ ...prev, [scheduleId]: data?.runs || [] }));
      setRunTotalsByScheduleId(prev => ({ ...prev, [scheduleId]: data?.total || 0 }));
    } catch {
      toastController.error({ title: t`Failed to load run history` });
    } finally {
      setLoadingRunsByScheduleId(prev => ({ ...prev, [scheduleId]: false }));
    }
  }, [agentId, api]);

  const handleToggleHistory = (scheduleId: number) => {
    const nextExpandedId = expandedHistoryId === scheduleId ? null : scheduleId;
    if (nextExpandedId !== null) {
      cancelEdit();
    }
    setExpandedHistoryId(nextExpandedId);
    if (nextExpandedId !== null && runsByScheduleId[nextExpandedId] === undefined) {
      void fetchRuns(nextExpandedId);
    }
  };

  const startEdit = (schedule: AgentSchedule) => {
    setShowCreate(false);
    setExpandedHistoryId(null);
    setEditingScheduleId(schedule.id);
    setEditName(schedule.name);
    setEditPrompt(schedule.prompt);
    setEditScheduleConfig(toScheduleConfig(schedule));
  };

  const cancelEdit = () => {
    setEditingScheduleId(null);
    setEditName('');
    setEditPrompt('');
    setEditScheduleConfig({ kind: 'daily', time: '09:00' });
  };

  const handleCreate = async () => {
    if (!newName.trim()) {
      toastController.error({ title: t`Schedule name is required` });
      return;
    }
    setCreating(true);
    try {
      const { schedule_type, schedule_cron } = fromScheduleConfig(newScheduleConfig);
      const resp = await api<AgentSchedule>(`/agents/${agentId}/schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          prompt: newPrompt.trim(),
          schedule_type,
          schedule_cron,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      if (resp?.data) {
        setSchedules(prev => [resp.data!, ...prev]);
        setShowCreate(false);
        setNewName('');
        setNewPrompt('');
        setNewScheduleConfig({ kind: 'daily', time: '09:00' });
        if (resp.data.enabled && resp.data.scheduler_sync_status !== 'synced') {
          warnIfScheduleNotSynced(resp.data);
        } else {
          toastController.success({ title: t`Schedule created` });
        }
      }
    } catch (e: any) {
      if (e?.message?.includes('409') || e?.status === 409) {
        toastController.error({ title: t`A schedule with this name already exists` });
      } else {
        toastController.error({ title: t`Failed to create schedule` });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (schedule: AgentSchedule) => {
    const newEnabled = !schedule.enabled;
    try {
      const resp = await api<AgentSchedule>(`/agents/${agentId}/schedules/${schedule.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: newEnabled }),
      });
      if (resp?.data) {
        setSchedules(prev => prev.map(s => (s.id === schedule.id ? resp.data! : s)));
        warnIfScheduleNotSynced(resp.data);
      }
    } catch {
      toastController.error({ title: t`Failed to update schedule` });
    }
  };

  const handleUpdate = async (schedule: AgentSchedule) => {
    if (!editName.trim()) {
      toastController.error({ title: t`Schedule name is required` });
      return;
    }
    setUpdatingScheduleId(schedule.id);
    try {
      const { schedule_type, schedule_cron } = fromScheduleConfig(editScheduleConfig);
      const resp = await api<AgentSchedule>(`/agents/${agentId}/schedules/${schedule.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          prompt: editPrompt.trim(),
          schedule_type,
          schedule_cron,
          timezone: schedule.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      if (resp?.data) {
        setSchedules(prev => prev.map(item => (item.id === schedule.id ? resp.data! : item)));
        cancelEdit();
        if (resp.data.enabled && resp.data.scheduler_sync_status !== 'synced') {
          warnIfScheduleNotSynced(resp.data);
        } else {
          toastController.success({ title: t`Schedule updated` });
        }
      }
    } catch (e: any) {
      if (e?.message?.includes('409') || e?.status === 409) {
        toastController.error({ title: t`A schedule with this name already exists` });
      } else {
        toastController.error({ title: t`Failed to update schedule` });
      }
    } finally {
      setUpdatingScheduleId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api(`/agents/${agentId}/schedules/${id}`, { method: 'DELETE' });
      setSchedules(prev => prev.filter(s => s.id !== id));
      if (editingScheduleId === id) {
        cancelEdit();
      }
      setRunsByScheduleId(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toastController.success({ title: t`Schedule deleted` });
    } catch {
      toastController.error({ title: t`Failed to delete schedule` });
    }
  };

  return (
    <section className='flex flex-col gap-3' data-testid='agent-schedule-section-section-schedules-add-create-cancel'>
      <div className='flex items-center justify-between'>
        <h3 className='text-xs font-semibold uppercase text-default-500 tracking-wider'>
          <Trans>Schedules</Trans>
        </h3>
        <Button
          size='sm'
          variant='flat'
          startContent={<Plus className='w-3.5 h-3.5' />}
          onPress={() => {
            cancelEdit();
            setShowCreate(!showCreate);
          }}
        >
          <Trans>Add</Trans>
        </Button>
      </div>

      {showCreate && (
        <div className='flex flex-col gap-2 p-3 rounded-lg border border-default-200 bg-default-50'>
          <Input
            label={t`Name`}
            value={newName}
            onValueChange={setNewName}
            placeholder={t`e.g. Daily summary report`}
          />
          <Textarea
            label={t`Prompt`}
            value={newPrompt}
            onValueChange={setNewPrompt}
            placeholder={t`What should the agent do on each run?`}
            minRows={2}
            maxRows={4}
          />
          <ScheduleConfigFields value={newScheduleConfig} onChange={setNewScheduleConfig} />
          <div className='flex gap-2 mt-1'>
            <Button size='sm' color='primary' isLoading={creating} onPress={() => void handleCreate()}>
              <Trans>Create</Trans>
            </Button>
            <Button size='sm' variant='flat' onPress={() => setShowCreate(false)}>
              <Trans>Cancel</Trans>
            </Button>
          </div>
        </div>
      )}

      {loading && schedules.length === 0 && (
        <p className='text-xs text-default-400'>
          <Trans>Loading…</Trans>
        </p>
      )}

      {!loading && schedules.length === 0 && !showCreate && (
        <p className='text-xs text-default-400'>
          <Trans>No scheduled tasks. Click Add to create one.</Trans>
        </p>
      )}

      {schedules.map(schedule => {
        const scheduleStatus = getScheduleStatusMeta(schedule);
        return (
        <div
          key={schedule.id}
          className='flex flex-col gap-3 p-3 rounded-lg border border-default-200 bg-content1'
        >
          <div className='flex items-start gap-3'>
            <Clock className='w-4 h-4 mt-0.5 text-default-400 shrink-0' />
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-2'>
                <span className='text-sm font-medium truncate'>{schedule.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${scheduleStatus.className}`}
                  title={scheduleStatus.title}
                >
                  {scheduleStatus.label}
                </span>
              </div>
              {schedule.prompt && (
                <p className='text-xs text-default-500 mt-0.5 line-clamp-2'>{schedule.prompt}</p>
              )}
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-default-400'>
                <span>
                  {formatSchedule(toScheduleConfig(schedule))}
                </span>
                {schedule.last_run_at > 0 && (
                  <span>
                    <Trans>Last run</Trans>: {formatTimestamp(schedule.last_run_at)}
                  </span>
                )}
                {schedule.next_run_at > 0 && (
                  <span>
                    <Trans>Next</Trans>: {formatTimestamp(schedule.next_run_at)}
                  </span>
                )}
              </div>
            </div>
            <div className='flex items-center gap-1 shrink-0'>
              <button
                type='button'
                className='p-1 rounded hover:bg-default-100 transition-colors'
                title={t`Edit`}
                onClick={() => startEdit(schedule)}
                data-testid={`agent-schedule-section-button-${schedule.id}-edit`}>
                <Pencil className='w-3.5 h-3.5 text-default-500' />
              </button>
              <button
                type='button'
                className='p-1 rounded hover:bg-default-100 transition-colors'
                title={t`Run history`}
                onClick={() => handleToggleHistory(schedule.id)}
                data-testid={`agent-schedule-section-button-${schedule.id}-run-history`}>
                <History className='w-3.5 h-3.5 text-default-500' />
              </button>
              <button
                type='button'
                className='p-1 rounded hover:bg-default-100 transition-colors'
                title={schedule.enabled ? t`Pause` : t`Enable`}
                onClick={() => void handleToggle(schedule)}
                data-testid={`agent-schedule-section-button-${schedule.id}-${schedule.enabled ? 'pause' : 'enable'}`}>
                <Power className={`w-3.5 h-3.5 ${schedule.enabled ? 'text-success-500' : 'text-default-400'}`} />
              </button>
              <button
                type='button'
                className='p-1 rounded hover:bg-danger-100 transition-colors'
                title={t`Delete`}
                onClick={() => void handleDelete(schedule.id)}
                data-testid={`agent-schedule-section-button-${schedule.id}-delete`}>
                <Trash2 className='w-3.5 h-3.5 text-danger-500' />
              </button>
            </div>
          </div>

          {editingScheduleId === schedule.id && (
            <div className='border-t border-default-100 pt-3 pl-7'>
              <div className='flex flex-col gap-2'>
                <Input
                  label={t`Name`}
                  value={editName}
                  onValueChange={setEditName}
                  placeholder={t`e.g. Daily summary report`}
                />
                <Textarea
                  label={t`Prompt`}
                  value={editPrompt}
                  onValueChange={setEditPrompt}
                  placeholder={t`What should the agent do on each run?`}
                  minRows={2}
                  maxRows={4}
                />
                <ScheduleConfigFields value={editScheduleConfig} onChange={setEditScheduleConfig} />
                <div className='flex gap-2 mt-1'>
                  <Button
                    size='sm'
                    color='primary'
                    isLoading={updatingScheduleId === schedule.id}
                    onPress={() => void handleUpdate(schedule)}
                  >
                    <Trans>Save</Trans>
                  </Button>
                  <Button
                    size='sm'
                    variant='flat'
                    isDisabled={updatingScheduleId === schedule.id}
                    onPress={cancelEdit}
                  >
                    <Trans>Cancel</Trans>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {expandedHistoryId === schedule.id && (
            <div className='border-t border-default-100 pt-3 pl-7'>
              <div className='mb-2 flex items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5 text-xs font-medium text-default-600'>
                  <ChevronDown className='h-3.5 w-3.5' />
                  <Trans>Run history</Trans>
                </div>
                <Button
                  size='sm'
                  variant='flat'
                  isLoading={loadingRunsByScheduleId[schedule.id]}
                  onPress={() => void fetchRuns(schedule.id)}
                >
                  <Trans>Refresh</Trans>
                </Button>
              </div>
              {loadingRunsByScheduleId[schedule.id] && runsByScheduleId[schedule.id] === undefined ? (
                <p className='text-xs text-default-400'>
                  <Trans>Loading run history…</Trans>
                </p>
              ) : (runsByScheduleId[schedule.id] || []).length === 0 ? (
                <p className='text-xs text-default-400'>
                  <Trans>No runs yet.</Trans>
                </p>
              ) : (
                <div className='flex flex-col gap-2'>
                  {(runsByScheduleId[schedule.id] || []).map(run => {
                    const statusMeta = getRunStatusMeta(run.status);
                    const StatusIcon = statusMeta.icon;
                    const detail = run.error_message || run.output_summary;
                    const duration = formatRunDuration(run);
                    return (
                      <div key={run.uuid} className='flex gap-2 text-xs'>
                        <StatusIcon className='mt-0.5 h-3.5 w-3.5 shrink-0 text-default-400' />
                        <div className='min-w-0 flex-1'>
                          <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${statusMeta.className}`}>
                              {statusMeta.label}
                            </span>
                            <span className='text-default-500'>{formatTimestamp(run.started_at)}</span>
                            {duration && <span className='text-default-400'>{duration}</span>}
                          </div>
                          {detail && (
                            <p className='mt-1 line-clamp-2 text-default-500'>{detail}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {(runTotalsByScheduleId[schedule.id] || 0) > (runsByScheduleId[schedule.id] || []).length && (
                    <p className='text-[11px] text-default-400'>
                      <Trans>Showing latest 10 runs.</Trans>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        );
      })}
    </section>
  );
});
