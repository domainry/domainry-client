/**
 * EditorModel - Abstract base class for editor models
 *
 * Represents the actual content/data being edited.
 * Separated from EditorInput to allow sharing models across multiple inputs.
 */

import { observable } from 'mobx';

export abstract class EditorModel {
  // 使用 observable.box 管理私有状态，避免 makeObservable 的类型问题
  private readonly _disposedState = observable.box(false);
  private readonly _resolvedState = observable.box(false);

  constructor() {
    // 不再需要 makeObservable，使用 observable.box 直接管理状态
  }

  /**
   * Resolve/load the model content.
   * Called when the model is first accessed.
   */
  async resolve(): Promise<void> {
    this._resolvedState.set(true);
  }

  /**
   * Whether the model has been resolved.
   */
  isResolved(): boolean {
    return this._resolvedState.get();
  }

  /**
   * Reset the resolved state (for subclasses that need to re-resolve).
   */
  protected resetResolved(): void {
    this._resolvedState.set(false);
  }

  /**
   * Reset resolved state when released to cache.
   * Forces re-resolve on next access to ensure fresh content.
   */
  resetResolvedForCache(): void {
    this._resolvedState.set(false);
  }

  /**
   * Mark as resolved (for subclasses that handle resolution themselves).
   */
  protected markResolved(): void {
    this._resolvedState.set(true);
  }

  /**
   * Whether the model is readonly.
   */
  get readonly(): boolean {
    return false;
  }

  /**
   * Whether the model has been disposed.
   */
  get isDisposed(): boolean {
    return this._disposedState.get();
  }

  /**
   * Dispose the model and clean up resources.
   */
  dispose(): void {
    if (this._disposedState.get()) return;
    this._disposedState.set(true);
  }
}
