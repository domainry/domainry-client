import { Channel, invoke } from '@tauri-apps/api/core';

type PtyEvent = { data: number[] } | { exit: number };
type Terminal = {
  id: string;
  native: string;
  group: string;
  cwd: string;
  text: string;
  decoder: TextDecoder;
  port?: MessagePort;
  seq: number;
  queue: Promise<void>;
};
type Packet = { type: 'INPUT'; data: string } | { type: 'RESIZE'; resize: { cols: number; rows: number } };
import type { LocalProject } from './projects.js';
export class DeckTerminals {
  private sessions = new Map<string, Terminal>();
  constructor(
    private projects: () => LocalProject[],
    private exit: (data: { terminalSessionId: string; groupId: string }) => void,
  ) {
    window.addEventListener('message', this.attach);
  }
  private attach = (event: MessageEvent) => {
    const msg = event.data;
    if (
      event.source !== window ||
      msg?.__bridge !== 'verdent:ipc-bridge' ||
      msg.channel !== 'verdent:terminal:attach'
    )
      return;
    const port = event.ports[0];
    if (!port) return;
    const { id, attachId } = msg.payload;
    const t = this.sessions.get(id);
    port.postMessage({ type: 'ACK', id, attachId, success: !!t });
    if (!t) {
      port.close();
      return;
    }
    t.port?.close();
    t.port = port;
    t.seq = 0;
    port.onmessage = ({ data }: MessageEvent<Packet>) => {
      if (t.port !== port) return;
      const action =
        data.type === 'INPUT'
          ? this.control(t, 'input', { data: data.data })
          : data.type === 'RESIZE'
            ? this.control(t, 'resize', data.resize)
            : null;
      action?.catch((error) => port.postMessage({ type: 'ERROR', error: String(error) }));
    };
    if (t.text) port.postMessage({ type: 'DATA', seq: t.seq++, data: t.text });
  };
  private control(t: Terminal, action: string, params: object = {}) {
    const work = t.queue.then(() => invoke<void>('terminal_control', { ...params, id: t.native, action }));
    t.queue = work.catch(() => {});
    return work;
  }
  private receive(t: Terminal, event: PtyEvent) {
    if (this.sessions.get(t.id) !== t) return;
    if ('exit' in event) {
      this.sessions.delete(t.id);
      t.port?.postMessage({ type: 'EXIT', exit: event.exit });
      t.port?.close();
      this.exit({ terminalSessionId: t.id, groupId: t.group });
      return;
    }
    const data = new Uint8Array(event.data);
    t.text = (t.text + t.decoder.decode(data, { stream: true })).slice(-262144);
    t.port?.postMessage({ type: 'DATA', seq: t.seq++, data });
  }
  private async destroy(t: Terminal) {
    this.sessions.delete(t.id);
    t.port?.close();
    await invoke('terminal_control', { id: t.native, action: 'close' });
  }
  closeProject(path: string) {
    for (const t of this.sessions.values()) if (t.cwd === path) void this.destroy(t).catch(() => {});
  }
  close() {
    window.removeEventListener('message', this.attach);
    for (const t of this.sessions.values()) void this.destroy(t).catch(() => {});
  }
  async invoke(action: string, [a, b, c]: any[]) {
    if (action === 'listByGroupId')
      return Array.from(this.sessions.values())
        .filter((t) => t.group === a)
        .map((t) => ({ id: t.id, type: 'user', cwd: t.cwd, groupId: t.group }));
    if (action === 'create') {
      const { terminalSessionId: id, terminalGroupId: group, projectId, cwd, cols, rows } = a;
      const project = this.projects().find((p) =>
        group === '__home__'
          ? projectId
            ? p.id === projectId
            : cwd
              ? p.path === cwd
              : p.id === 1
          : p.workspaceId === group,
      );
      if (
        !id ||
        this.sessions.has(id) ||
        !project ||
        (projectId != null && projectId !== project.id) ||
        (cwd && cwd !== project.path)
      )
        throw Error('终端工作区无效');
      const t: Terminal = {
        id,
        native: crypto.randomUUID(),
        group,
        cwd: project.path,
        text: '',
        decoder: new TextDecoder(),
        seq: 0,
        queue: Promise.resolve(),
      };
      this.sessions.set(id, t);
      try {
        await invoke('terminal_open', {
          id: t.native,
          cwd: t.cwd,
          cols,
          rows,
          output: new Channel<PtyEvent>((e) => this.receive(t, e)),
        });
        if (this.sessions.get(id) !== t) await invoke('terminal_control', { id: t.native, action: 'close' });
        return id;
      } catch (error) {
        if (this.sessions.get(id) === t) this.sessions.delete(id);
        throw error;
      }
    }
    const t = this.sessions.get(action === 'updateGroup' ? a.terminalSessionId : a);
    if (!t) {
      if (action === 'destroy') return;
      throw Error('终端已退出');
    }
    switch (action) {
      case 'input':
        return this.control(t, action, { data: b });
      case 'resize':
        return this.control(t, action, { cols: b, rows: c });
      case 'destroy':
        return this.destroy(t);
      case 'updateGroup':
        if (
          a.terminalGroupId !== '__home__' &&
          !this.projects().some((p) => p.path === t.cwd && p.workspaceId === a.terminalGroupId)
        )
          throw Error('未知终端组');
        t.group = a.terminalGroupId;
        return;
      case 'getContent':
        return t.text
          .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
          .split(/\r?\n/)
          .slice(-(b || 1000))
          .join('\n')
          .slice(-(c || 262144));
      default:
        throw Error('未知终端请求');
    }
  }
}
