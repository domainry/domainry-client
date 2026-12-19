import { makeAutoObservable, observable, runInAction } from 'mobx';

import { ipcService } from '../services/IPCService';
import { TerminalModel } from './TerminalModel';

/**
 * Manage a group of terminals within a session, including active tab state.
 */
export class TerminalGroupModel {
  terminals: TerminalModel[] = [];
  activeTerminalId: string | null = null;
  private terminalNames = observable.map<string, string>();
  private terminalNumbers = observable.map<string, number>();
  private nextTerminalNumber = 1;

  get empty() {
    return this.terminals.length === 0;
  }

  constructor(
    public groupId: string,
    public projectId: number | undefined,
    public getCwd: () => string,
  ) {
    makeAutoObservable(this, {
      terminals: observable.ref,
      activeTerminalId: observable,
    });
  }

  getDisplayName(terminal: TerminalModel, index: number): string {
    const custom = this.terminalNames.get(terminal.id);
    if (custom) return custom;
    return `Terminal ${this.terminalNumbers.get(terminal.id) ?? index + 1}`;
  }

  renameTerminal = (id: string, name: string) => {
    const trimmed = name.trim();
    if (trimmed) {
      this.terminalNames.set(id, trimmed);
    } else {
      this.terminalNames.delete(id);
    }
  };

  get activeTerminal(): TerminalModel | null {
    if (!this.terminals.length) return null;
    if (!this.activeTerminalId) return this.terminals[0] ?? null;
    return this.terminals.find(t => t.id === this.activeTerminalId) ?? this.terminals[0] ?? null;
  }

  setActiveById = (id: string) => {
    if (!this.terminals.some(t => t.id === id)) return;
    this.activeTerminalId = id;
  };

  killTerminal = async (id: string) => {
    const terminal = this.terminals.find(t => t.id === id);
    if (!terminal) return;
    await terminal.destroy();
    await this.initTerminals();
  };

  createTerminal() {
    return this.createTerminalByType('user');
  }

  createAndActiveTerminal() {
    const terminal = this.createTerminal();
    this.setActiveById(terminal.id);
    return terminal;
  }

  private createTerminalByType = (type: 'user' = 'user', terminalSessionId?: string) => {
    const terminal = new TerminalModel({
      terminalGroup: this,
      type,
      terminalSessionId,
    });
    this.terminalNumbers.set(terminal.id, this.nextTerminalNumber);
    this.nextTerminalNumber += 1;
    terminal.events.on('exit', () => {
      runInAction(() => {
        this.terminals = this.terminals.filter(t => t !== terminal);
        this.terminalNames.delete(terminal.id);
        this.terminalNumbers.delete(terminal.id);
        if (this.terminals.length === 0) {
          this.nextTerminalNumber = 1;
        }
        if (this.activeTerminalId === terminal.id) {
          this.activeTerminalId = this.terminals[0]?.id ?? null;
        }
      });
    });
    this.terminals = [...this.terminals, terminal];
    this.activeTerminalId = terminal.id;
    return terminal;
  };

  initTerminals = async () => {
    const existingTerminals = await ipcService.terminal.listByGroupId(this.groupId);

    const currentIds = new Set(this.terminals.map(t => t.id).filter(Boolean));
    const existingIds = new Set(existingTerminals.map(t => t.id));

    // Only prune terminals that are known to the backend (created or creating)
    // but no longer exist there. Locally-created drafts (no backend record yet)
    // must be preserved so they are not wiped by a concurrent initTerminals.
    const toRemove = this.terminals.filter(
      t => t.id && t.hasBackendRecord && !existingIds.has(t.id),
    );
    const toAdd = existingTerminals.filter(t => !currentIds.has(t.id));

    runInAction(() => {
      this.terminals = this.terminals.filter(t => !toRemove.includes(t));
      for (const terminal of toRemove) {
        this.terminalNames.delete(terminal.id);
        this.terminalNumbers.delete(terminal.id);
      }
      if (this.terminals.length === 0) {
        this.nextTerminalNumber = 1;
      }
      // Normalize active id if removed or not set
      if (!this.terminals.some(t => t.id === this.activeTerminalId)) {
        this.activeTerminalId = this.terminals[0]?.id ?? null;
      }
    });
    for (const item of toAdd) {
      this.createTerminalByType(item.type, item.id);
    }
  };

  updateContext = async (context: {
    groupId?: string;
    projectId?: number;
    getCwd?: () => string;
  }) => {
    const prevGroupId = this.groupId;

    if (context.groupId !== undefined) {
      this.groupId = context.groupId;
    }
    if (context.projectId !== undefined) {
      this.projectId = context.projectId;
    }
    if (context.getCwd !== undefined) {
      this.getCwd = context.getCwd;
    }

    if (context.groupId !== undefined && context.groupId !== prevGroupId) {
      await Promise.all(this.terminals.map(terminal => terminal.syncGroupBinding()));
    }
  };

  handleTerminalCreated = (terminalSessionId: string) => {
    this.createTerminalByType('user', terminalSessionId);
    this.setActiveById(terminalSessionId);
  };

  handleTerminalExit = (terminalSessionId: string) => {
    const terminal = this.terminals.find(t => t.id === terminalSessionId);
    if (!terminal) return;
    terminal.events.emit('exit');
  };
}
