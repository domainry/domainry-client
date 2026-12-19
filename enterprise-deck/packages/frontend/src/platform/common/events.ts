/**
 * Event system for platform services
 * Provides a simple pub-sub mechanism for decoupled communication
 */

export interface IDisposable {
  dispose(): void;
}

export interface Event<T> {
  (listener: (e: T) => void): IDisposable;
}

export class Emitter<T> {
  private listeners: Set<(e: T) => void> = new Set();
  private disposed = false;

  get event(): Event<T> {
    return (listener: (e: T) => void): IDisposable => {
      if (this.disposed) {
        return { dispose: () => {} };
      }

      this.listeners.add(listener);

      return {
        dispose: () => {
          this.listeners.delete(listener);
        },
      };
    };
  }

  fire(event: T): void {
    if (this.disposed) {
      return;
    }

    this.listeners.forEach(listener => {
      try {
        listener(event);
      } catch (error) {
        console.error('Error in event listener:', error);
      }
    });
  }

  dispose(): void {
    this.listeners.clear();
    this.disposed = true;
  }

  hasListeners(): boolean {
    return this.listeners.size > 0;
  }
}

export class EventMultiplexer<T> implements IDisposable {
  private readonly emitter = new Emitter<T>();
  private subscriptions = new Map<Event<T>, IDisposable>();

  get event(): Event<T> {
    return this.emitter.event;
  }

  add(event: Event<T>): void {
    const subscription = event(e => this.emitter.fire(e));
    this.subscriptions.set(event, subscription);
  }

  remove(event: Event<T>): void {
    const subscription = this.subscriptions.get(event);
    if (subscription) {
      subscription.dispose();
      this.subscriptions.delete(event);
    }
  }

  dispose(): void {
    this.subscriptions.forEach(subscription => subscription.dispose());
    this.subscriptions.clear();
    this.emitter.dispose();
  }
}

export class DisposableStore implements IDisposable {
  private disposables = new Set<IDisposable>();
  private disposed = false;

  add<T extends IDisposable>(disposable: T): T {
    if (this.disposed) {
      disposable.dispose();
      return disposable;
    }

    this.disposables.add(disposable);
    return disposable;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.disposables.forEach(d => d.dispose());
    this.disposables.clear();
  }

  clear(): void {
    this.disposables.forEach(d => d.dispose());
    this.disposables.clear();
  }
}

export function combinedDisposable(...disposables: IDisposable[]): IDisposable {
  return {
    dispose: () => {
      disposables.forEach(d => d.dispose());
    },
  };
}
