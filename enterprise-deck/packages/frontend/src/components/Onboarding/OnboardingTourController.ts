import { makeAutoObservable } from 'mobx';

import { safeGetStorage, safeSetStorage } from '@/utils/storage';

import type {
  OnboardingConfig,
  OnboardingPlacement,
  OnboardingStep,
  OnboardingStepInput,
} from './types';

const ANCHOR_WAIT_TIMEOUT_MS = 2000;

export function getOnboardingShownStorageKey(tourId: string): string {
  return `onboarding:shown:${tourId}`;
}

export function hasOnboardingTourShown(tourId: string): boolean {
  return safeGetStorage<boolean>(getOnboardingShownStorageKey(tourId), false);
}

interface AnchorRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function areAnchorRectsEqual(a: AnchorRect | undefined, b: AnchorRect): boolean {
  return a?.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

export class OnboardingTourController {
  isOpen = false;
  ready = false;
  currentStepId: string | null = null;

  readonly tourId: string;
  readonly steps: OnboardingStep[];

  private anchorRects = new Map<string, AnchorRect>();
  private anchorElements = new Map<string, Element>();
  private started = false;

  constructor(config: OnboardingConfig) {
    this.tourId = config.tourId;
    this.steps = this.normalizeSteps(config.steps);

    makeAutoObservable(this, {}, { autoBind: true });
  }

  get visibleSteps(): OnboardingStep[] {
    return this.steps.filter(step => this.anchorElements.has(step.id));
  }

  get currentStep(): OnboardingStep | null {
    if (!this.currentStepId) return null;
    return this.getStepById(this.currentStepId);
  }

  get currentStepIndex(): number {
    if (!this.currentStepId) return -1;
    return this.visibleSteps.findIndex(step => step.id === this.currentStepId);
  }

  get canPrev(): boolean {
    return this.currentStepIndex > 0;
  }

  get canNext(): boolean {
    return this.currentStepIndex >= 0 && this.currentStepIndex < this.visibleSteps.length - 1;
  }

  get totalSteps(): number {
    return this.visibleSteps.length;
  }

  get isLastStep(): boolean {
    return this.currentStepIndex === this.visibleSteps.length - 1;
  }

  get stepProgressText(): string {
    if (this.currentStepIndex < 0 || this.visibleSteps.length === 0) return '';
    return `${this.currentStepIndex + 1}/${this.visibleSteps.length}`;
  }

  get currentPlacement(): OnboardingPlacement {
    return this.currentStep?.placement ?? 'bottom';
  }

  get currentAnchorRect(): AnchorRect | null {
    if (!this.currentStepId) return null;
    return this.anchorRects.get(this.currentStepId) ?? null;
  }

  get currentAnchorElement(): Element | null {
    if (!this.currentStepId) return null;
    return this.anchorElements.get(this.currentStepId) ?? null;
  }

  async start(): Promise<void> {
    if (this.started || this.hasShown()) {
      this.ready = true;
      return;
    }
    this.started = true;

    await this.waitForAnchors();

    this.ready = true;
    if (this.visibleSteps.length === 0) {
      return;
    }

    this.currentStepId = this.visibleSteps[0].id;
    this.runCurrentStepEnter();
    this.isOpen = true;
  }

  private async waitForAnchors(): Promise<void> {
    const deadline = Date.now() + ANCHOR_WAIT_TIMEOUT_MS;
    while (Date.now() < deadline) {
      this.refreshAnchors();
      if (this.visibleSteps.length === this.steps.length) return;
      await this.sleep(100);
    }
    this.refreshAnchors();
  }

  close(): void {
    this.isOpen = false;
    this.markShown();
  }

  next(): void {
    if (!this.currentStepId) return;
    if (!this.canNext) {
      this.finish();
      return;
    }

    const nextStep = this.visibleSteps[this.currentStepIndex + 1];
    if (!nextStep) return;
    this.currentStepId = nextStep.id;
    this.runCurrentStepEnter();
  }

  prev(): void {
    if (!this.currentStepId || !this.canPrev) return;

    const prevStep = this.visibleSteps[this.currentStepIndex - 1];
    if (!prevStep) return;
    this.currentStepId = prevStep.id;
    this.runCurrentStepEnter();
  }

  finish(): void {
    this.isOpen = false;
    this.markShown();
  }

  skip(): void {
    this.isOpen = false;
    this.markShown();
  }

  hasShown(): boolean {
    return safeGetStorage<boolean>(this.getStorageKey(), false);
  }

  markShown(): void {
    safeSetStorage(this.getStorageKey(), true);
  }

  refreshAnchors(): void {
    this.runPendingStepEnter();

    const nextElements = new Map<string, Element>();
    const nextRects = new Map<string, AnchorRect>();
    let changed = false;

    for (const step of this.steps) {
      const element = document.querySelector(`[data-onboarding-id="${step.anchorId}"]`);
      if (!element) {
        continue;
      }

      const rect = this.getElementRect(element);
      nextElements.set(step.id, element);
      nextRects.set(step.id, rect);

      if (this.anchorElements.get(step.id) !== element || !areAnchorRectsEqual(this.anchorRects.get(step.id), rect)) {
        changed = true;
      }
    }

    if (nextElements.size !== this.anchorElements.size || nextRects.size !== this.anchorRects.size) {
      changed = true;
    }

    if (!changed) {
      return;
    }

    this.anchorElements = nextElements;
    this.anchorRects = nextRects;

    if (!this.currentStepId) {
      return;
    }

    const stillVisible = this.visibleSteps.some(step => step.id === this.currentStepId);
    if (stillVisible) {
      return;
    }

    this.currentStepId = this.visibleSteps[0]?.id ?? null;
    this.runCurrentStepEnter();
    if (!this.currentStepId) {
      this.isOpen = false;
    }
  }

  getStepById(stepId: string): OnboardingStep | null {
    return this.steps.find(step => step.id === stepId) ?? null;
  }

  private runPendingStepEnter(): void {
    const firstMissingStep = this.steps.find(step => !this.anchorElements.has(step.id));
    firstMissingStep?.onEnter?.();
  }

  private runCurrentStepEnter(): void {
    this.currentStep?.onEnter?.();
  }

  private normalizeSteps(inputs: OnboardingStepInput[]): OnboardingStep[] {
    return inputs.map((step, index) => ({
      ...step,
      id: `step-${index}`,
    }));
  }

  private getElementRect(element: Element): AnchorRect {
    const rect = element.getBoundingClientRect();
    return {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    };
  }

  private getStorageKey(): string {
    return getOnboardingShownStorageKey(this.tourId);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  }
}
