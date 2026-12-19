/**
 * MobX Adapter for @service-store-sdk
 * Allows using MobX as the underlying state management library
 */

import { makeAutoObservable, reaction } from 'mobx';
import type { IReactionDisposer } from 'mobx';
import type { IStateStore, IStoreFactory } from '@verdent/service-store-sdk';

/**
 * MobX adapter that implements IStoreFactory
 * This adapter bridges MobX observable stores with service-store-sdk
 */
export class MobXAdapter<TState, TActions> implements IStoreFactory<TState, TActions> {
  create(
    initialState: TState,
    actionsFactory: (
      set: (
        partial:
          | Partial<TState & TActions>
          | ((s: TState & TActions) => Partial<TState & TActions>),
      ) => void,
      get: () => TState & TActions,
    ) => Partial<TActions>,
  ): IStateStore<TState & TActions> {
    // Create a MobX observable store
    class MobXStore {
      // State
      state: TState & Partial<TActions>;

      // Actions
      actions: Partial<TActions>;

      // Listeners for subscribe
      private listeners = new Set<(state: TState & TActions) => void>();

      // Reaction disposer，用于在销毁时清理
      private reactionDisposer: IReactionDisposer | null = null;

      constructor() {
        // Initialize state
        this.state = { ...initialState } as TState & Partial<TActions>;

        // Create actions with set/get helpers
        const set = (
          partial:
            | Partial<TState & TActions>
            | ((s: TState & TActions) => Partial<TState & TActions>),
        ) => {
          if (typeof partial === 'function') {
            const updates = partial(this.getState());
            Object.assign(this.state, updates);
          } else {
            Object.assign(this.state, partial);
          }
        };

        const get = () => this.getState();

        this.actions = actionsFactory(set, get);

        // Merge actions into state
        Object.assign(this.state, this.actions);

        // Make the store observable
        makeAutoObservable(this);

        // Auto-notify listeners when state changes
        this.reactionDisposer = reaction(
          () => this.state,
          state => {
            this.notifyListeners(state as TState & TActions);
          },
          {
            // Deep comparison to detect any changes
            equals: (a, b) => a === b,
          },
        );
      }

      getState(): TState & TActions {
        return this.state as TState & TActions;
      }

      setState(partial: Partial<TState & TActions>): void {
        Object.assign(this.state, partial);
      }

      subscribe(listener: (state: TState & TActions) => void): () => void {
        this.listeners.add(listener);

        return () => {
          this.listeners.delete(listener);
        };
      }

      destroy(): void {
        if (this.reactionDisposer) {
          this.reactionDisposer();
          this.reactionDisposer = null;
        }
        this.listeners.clear();
      }

      private notifyListeners(state: TState & TActions): void {
        this.listeners.forEach(listener => {
          try {
            listener(state);
          } catch (error) {
            console.error('Error in state listener:', error);
          }
        });
      }
    }

    const store = new MobXStore();

    // Return IStateStore interface
    return {
      getState: () => store.getState(),
      setState: partial => store.setState(partial),
      subscribe: listener => store.subscribe(listener),
      destroy: () => {
        store.destroy();
      },
    };
  }
}

/**
 * Default MobX adapter instance
 */
export const mobxAdapter = new MobXAdapter();
