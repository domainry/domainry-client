import { UserMessageBlock } from '@verdent/shared';

import { ipcService } from '@/services/IPCService';

const MAX_HISTORY = 100;

class PromptHistory {
  private history: UserMessageBlock[][] = [];
  private loadPromise: Promise<void> | null = null;

  ensureLoaded(): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = this.doLoad();
    }
    return this.loadPromise;
  }

  private async doLoad(): Promise<void> {
    try {
      this.history = (await ipcService.promptHistory.load()) ?? [];
    } catch (e) {
      console.warn('Failed to load prompt history:', e);
    }
  }

  push(blocks: UserMessageBlock[]): void {
    const hasContent = blocks.some(block =>
      block.content.some(
        item =>
          (item.type === 'text' && item.text.trim()) ||
          item.type === 'mention' ||
          item.type === 'command',
      ),
    );
    if (!hasContent) return;

    const newJson = JSON.stringify(blocks);
    if (this.history.length > 0 && JSON.stringify(this.history[0]) === newJson) {
      return;
    }

    this.history.unshift(blocks);

    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(0, MAX_HISTORY);
    }

    ipcService.promptHistory.append(blocks).catch(e => {
      console.warn('Failed to save prompt history:', e);
    });
  }

  getLength(): number {
    return this.history.length;
  }

  getAt(index: number): UserMessageBlock[] | null {
    return this.history[index] ?? null;
  }
}

export const promptHistory = new PromptHistory();
