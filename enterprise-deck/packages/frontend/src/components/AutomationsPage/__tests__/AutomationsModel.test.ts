import { describe, expect, it, vi } from 'vitest';
import { AUTOMATION_PROMPT_MAX_CHARS } from '../automationLimits';
import { AutomationsModel } from '../AutomationsModel';

function createModel() {
  const ipc = {
    automations: {
      list: vi.fn(async (): Promise<any[]> => []),
      get: vi.fn(async (id: string) => ({ job_id: id, description: 'A', prompt: 'Prompt', group_id: 's1' })),
      create: vi.fn(async () => ({ data: { job_id: 'new' } })),
      update: vi.fn(async () => ({ data: { job_id: 'a' } })),
      delete: vi.fn(async () => undefined),
      run: vi.fn(async () => ({ status: 'done' })),
      listExecutions: vi.fn(async () => ({ records: [], has_more: false })),
    },
  };
  const workbench = { openMain: vi.fn(), resolveManagerChatTarget: vi.fn(() => ({ id: 's1' })) };
  const appView = { showErrorToast: vi.fn() };
  const sendMessageToSession = vi.fn();
  const managerSession = {
    managerSessions: [{ id: 's1', name: 'Snake game' }],
    sendMessageToSession,
  };
  return {
    model: new AutomationsModel({ ipc: ipc as any, appView: appView as any, workbench: workbench as any, managerSession: managerSession as any }),
    ipc,
    appView,
    workbench,
    managerSession,
  };
}

describe('AutomationsModel', () => {
  it('loads jobs', async () => {
    const { model, ipc } = createModel();
    ipc.automations.list.mockResolvedValueOnce([{ job_id: 'a', description: 'A' }]);
    await model.load();
    expect(model.jobs).toHaveLength(1);
  });

  it('opens detail and loads executions', async () => {
    const { model, ipc } = createModel();
    await model.openDetail('a');
    expect(model.view).toBe('detail');
    expect(ipc.automations.get).toHaveBeenCalledWith('a');
    expect(ipc.automations.listExecutions).toHaveBeenCalledWith('a', { limit: 50 });
  });

  it('loads more executions with cursor', async () => {
    const { model, ipc } = createModel();
    const first50 = Array.from({ length: 50 }, (_, index) => ({
      execution_id: `first-${index}`,
      slot_at: `2026-04-27T00:${String(49 - index).padStart(2, '0')}:00.000Z`,
    }));
    const next10 = Array.from({ length: 10 }, (_, index) => ({
      execution_id: `next-${index}`,
      slot_at: `2026-04-26T00:${String(9 - index).padStart(2, '0')}:00.000Z`,
    }));
    ipc.automations.listExecutions
      .mockResolvedValueOnce({ records: first50, has_more: true, next_cursor: first50[49].slot_at })
      .mockResolvedValueOnce({ records: next10, has_more: false });

    await model.openDetail('a');
    await model.loadMoreExecutions();

    expect(ipc.automations.listExecutions).toHaveBeenLastCalledWith('a', {
      limit: 50,
      before: first50[49].slot_at,
    });
    expect(model.executions).toHaveLength(60);
    expect(model.executionHasMore).toBe(false);
  });

  it('ignores load more result after leaving detail', async () => {
    const { model, ipc } = createModel();
    const morePromise = new Promise(resolve => {
      setTimeout(() => resolve({ records: [{ execution_id: 'late', slot_at: '2026-04-26T00:00:00.000Z' }], has_more: false }), 0);
    });
    ipc.automations.listExecutions
      .mockResolvedValueOnce({
        records: [{ execution_id: 'first', slot_at: '2026-04-27T00:00:00.000Z' }],
        has_more: true,
        next_cursor: '2026-04-27T00:00:00.000Z',
      })
      .mockReturnValueOnce(morePromise as any);

    await model.openDetail('a');
    const promise = model.loadMoreExecutions();
    model.backToList();
    await promise;

    expect(model.executions).toEqual([]);
  });

  it('opens execution session at numeric message id', () => {
    const { model, workbench } = createModel();
    model.openExecutionSession({
      execution_id: 'e1',
      job_id: 'a',
      slot_at: '2026-04-27T00:00:00.000Z',
      trigger_type: 'manual',
      status: 'done',
      prompt_snapshot: 'Prompt',
      target: { type: 'manager_session' },
      message: { session_id: 's1', user_message_id: '123' },
      created_at: '2026-04-27T00:00:00.000Z',
      updated_at: '2026-04-27T00:00:00.000Z',
    });
    expect(workbench.openMain).toHaveBeenCalledWith('manager-session', { id: 's1', messageId: 123 });
  });

  it('opens execution session without message id when id is not numeric', () => {
    const { model, workbench } = createModel();
    model.openExecutionSession({
      execution_id: 'e1',
      job_id: 'a',
      slot_at: '2026-04-27T00:00:00.000Z',
      trigger_type: 'manual',
      status: 'done',
      prompt_snapshot: 'Prompt',
      target: { type: 'manager_session' },
      message: { session_id: 's1', user_message_id: 'queued-1' },
      created_at: '2026-04-27T00:00:00.000Z',
      updated_at: '2026-04-27T00:00:00.000Z',
    });
    expect(workbench.openMain).toHaveBeenCalledWith('manager-session', { id: 's1' });
  });

  it('applies template into create draft', () => {
    const { model } = createModel();
    model.openCreate();
    model.applyTemplate({ id: 't', title: 'T', description: 'D', prompt: 'P', schedule_config: { kind: 'daily', time: '09:00' } });
    expect(model.modalDraft?.prompt).toBe('P');
    expect(model.modalDraft?.schedule_config).toEqual({ kind: 'daily', time: '09:00' });
  });

  it('custom save sends schedule request to Manager instead of IPC create', async () => {
    const { model, ipc, managerSession, workbench } = createModel();
    model.openCreate();
    model.setDraft({ prompt: 'Prompt', manager_session_id: 's1', schedule_config: { kind: 'custom', text: 'every third workday' } });
    await model.saveModal();
    expect(ipc.automations.create).not.toHaveBeenCalled();
    expect(managerSession.sendMessageToSession).toHaveBeenCalledWith('s1', [
      { type: 'paragraph', content: [{ type: 'command', command: 'schedule' }, { type: 'text', text: ' Create scheduled task: every third workday\nRun: Prompt' }] },
    ]);
    expect(workbench.openMain).toHaveBeenCalledWith('manager-session', { id: 's1' });
  });

  it('opens raw cron jobs as custom using readable text when available', () => {
    const { model } = createModel();
    model.openEdit({
      job_id: 'raw',
      prompt: 'Prompt',
      group_id: 's1',
      cron_expr: '*/2 * * * *',
      human_readable: 'Every 2 minutes',
      schedule_config: { kind: 'custom', text: 'Every 2 minutes' },
    } as any);
    expect(model.modalDraft?.schedule_config).toEqual({ kind: 'custom', text: 'Every 2 minutes' });
  });

  it('does not save when modal prompt exceeds limit', async () => {
    const { model, ipc, appView } = createModel();
    model.openCreate();
    model.setDraft({
      prompt: 'x'.repeat(AUTOMATION_PROMPT_MAX_CHARS + 1),
      manager_session_id: 's1',
      schedule_config: { kind: 'daily', time: '09:00' },
    });

    expect(model.promptTooLong).toBe(true);
    expect(model.modalSaveDisabled).toBe(true);

    await model.saveModal();

    expect(ipc.automations.create).not.toHaveBeenCalled();
    expect(appView.showErrorToast).toHaveBeenCalledWith(
      'Failed to save scheduled task',
      expect.objectContaining({ message: `Prompt must be ${AUTOMATION_PROMPT_MAX_CHARS} characters or less` }),
    );
  });

  it('shows common error toast on save failure', async () => {
    const { model, ipc, appView } = createModel();
    const error = { code: 'SCHEDULE_CONFLICT', message: 'conflict' };
    ipc.automations.create.mockRejectedValueOnce(error);
    model.openCreate();
    model.setDraft({ prompt: 'Prompt', manager_session_id: 's1', schedule_config: { kind: 'daily', time: '09:00' } });
    await model.saveModal();
    expect(appView.showErrorToast).toHaveBeenCalledWith('Failed to save scheduled task', error);
  });
});
