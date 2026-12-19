import type { TagData, TagUpdateData } from '@verdent/main/types';
import { makeAutoObservable, runInAction } from 'mobx';

import { ipcService } from '../services/IPCService';

/**
 * Tag Model - manages tags for a project
 */
export class TagModel {
  tags: TagData[] = [];
  loading = false;

  constructor(private projectId: number) {
    makeAutoObservable(this);
  }

  /** Load all tags for this project */
  async load() {
    this.loading = true;
    try {
      const tags = await ipcService.tags.getByProject(this.projectId);
      runInAction(() => {
        this.tags = tags;
      });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  /** Create a new tag */
  async create(name: string, color: string): Promise<TagData> {
    const tag = await ipcService.tags.create(this.projectId, name, color);
    runInAction(() => {
      this.tags = [tag, ...this.tags];
    });
    return tag;
  }

  /** Update a tag */
  async update(id: string, data: TagUpdateData): Promise<TagData> {
    const updatedTag = await ipcService.tags.update(id, data);
    runInAction(() => {
      const index = this.tags.findIndex(t => t.id === id);
      if (index !== -1) {
        this.tags = [...this.tags.slice(0, index), updatedTag, ...this.tags.slice(index + 1)];
      }
    });
    return updatedTag;
  }

  /** Delete a tag */
  async delete(id: string): Promise<void> {
    await ipcService.tags.delete(id);
    runInAction(() => {
      this.tags = this.tags.filter(t => t.id !== id);
    });
  }

  /** Get tag by id from local cache */
  getById(id: string): TagData | undefined {
    return this.tags.find(t => t.id === id);
  }

  /** Get multiple tags by ids from local cache */
  getByIds(ids: string[]): TagData[] {
    const idSet = new Set(ids);
    return this.tags.filter(t => idSet.has(t.id));
  }

  /** Reorder tags by providing the new ordered ids (optimistic update + rollback) */
  async reorder(orderedIds: string[]): Promise<void> {
    const previousTags = [...this.tags];
    const idToTag = new Map(this.tags.map(t => [t.id, t]));
    const orderedSet = new Set(orderedIds);
    const reordered = orderedIds.map(id => idToTag.get(id)).filter(Boolean) as TagData[];
    const remaining = this.tags.filter(t => !orderedSet.has(t.id));
    const fullOrder = [...reordered, ...remaining];
    runInAction(() => {
      this.tags = fullOrder;
    });
    try {
      await ipcService.tags.reorder(
        this.projectId,
        fullOrder.map(t => t.id),
      );
    } catch {
      // Rollback on failure
      runInAction(() => {
        this.tags = previousTags;
      });
    }
  }

  /** Check if a tag name exists (case-insensitive) */
  async findByName(name: string): Promise<TagData | undefined> {
    return await ipcService.tags.findByName(this.projectId, name);
  }
}
