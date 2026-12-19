import { makeAutoObservable, runInAction } from 'mobx';
import { quickAccessRegistry } from './QuickAccessRegistry';
import type { IQuickPickItem, QuickAccessContext } from './types';

export class QuickAccessService {
  visible = false;
  query = '';
  items: IQuickPickItem[] = [];
  loading = false;
  context: QuickAccessContext | null = null;
  private searchId = 0;

  constructor() {
    makeAutoObservable(this);
  }

  show(context: QuickAccessContext, initialQuery = ''): void {
    this.visible = true;
    this.context = context;
    this.query = initialQuery;
    this.search(initialQuery);
  }

  hide(): void {
    this.visible = false;
    this.reset();
  }

  async search(query: string): Promise<void> {
    this.query = query;

    if (!query.trim()) {
      runInAction(() => {
        this.items = [];
        this.loading = false;
      });
      return;
    }

    this.loading = true;
    this.performSearch(query);
  }

  private async performSearch(query: string): Promise<void> {
    const currentSearchId = ++this.searchId;

    const match = quickAccessRegistry.getProvider(query);
    if (!match || !this.context) {
      runInAction(() => {
        if (currentSearchId === this.searchId) {
          this.items = [];
          this.loading = false;
        }
      });
      return;
    }

    try {
      const items = await match.provider.provide(match.strippedQuery, this.context);
      runInAction(() => {
        if (currentSearchId === this.searchId) {
          this.items = items;
          this.loading = false;
        }
      });
    } catch (error) {
      console.error('QuickAccess search failed:', error);
      runInAction(() => {
        if (currentSearchId === this.searchId) {
          this.items = [];
          this.loading = false;
        }
      });
    }
  }

  getPlaceholder(): string {
    const match = quickAccessRegistry.getProvider(this.query);
    return match?.descriptor.placeholder || 'Type to search...';
  }

  private reset(): void {
    this.query = '';
    this.items = [];
    this.loading = false;
    this.context = null;
  }
}

export const quickAccessService = new QuickAccessService();
