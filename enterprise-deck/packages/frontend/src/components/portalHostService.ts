import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { ComponentType } from 'react';

const DEFAULT_ANIMATION_DURATION = 300;

interface PortalModalContract {
  isOpen: boolean;
  onClose: () => void;
}

export class PortalEntry<P = Record<string, unknown>> {
  Component: ComponentType<P & PortalModalContract>;
  props: P | null = null;
  isOpen = false;
  shouldRender = false;
  private animationDuration: number;
  private timerId: ReturnType<typeof setTimeout> | null = null;

  constructor(Component: ComponentType<P & PortalModalContract>, animationDuration: number) {
    this.Component = Component;
    this.animationDuration = animationDuration;
    makeAutoObservable<this, 'animationDuration' | 'timerId'>(this, {
      Component: false,
      animationDuration: false,
      timerId: false,
      props: observable.ref,
    });
  }

  open(props: P) {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.props = props;
    this.isOpen = true;
    this.shouldRender = true;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.timerId = setTimeout(() => {
      runInAction(() => {
        this.shouldRender = false;
        this.props = null;
        this.timerId = null;
      });
    }, this.animationDuration);
  }
}

class PortalHostService {
  entries = observable.map<string, PortalEntry<any>>();

  constructor() {
    makeAutoObservable(this);
  }

  register<P>(
    id: string,
    Component: ComponentType<P & PortalModalContract>,
    animationDuration: number,
  ): PortalEntry<P> {
    if (!this.entries.has(id)) {
      this.entries.set(id, new PortalEntry(Component, animationDuration));
    }
    return this.entries.get(id) as PortalEntry<P>;
  }
}

export const portalHostService = new PortalHostService();

export interface PortalController<P> {
  open: (props: P) => void;
  close: () => void;
}

let idCounter = 0;

export function createPortalModal<P>(
  Component: ComponentType<P & PortalModalContract>,
  options?: { animationDuration?: number },
): PortalController<P> {
  const id = `portal-modal-${++idCounter}`;
  const entry = portalHostService.register<P>(
    id,
    Component,
    options?.animationDuration ?? DEFAULT_ANIMATION_DURATION,
  );
  return {
    open: (props: P) => entry.open(props),
    close: () => entry.close(),
  };
}
