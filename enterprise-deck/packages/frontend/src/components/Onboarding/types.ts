export type OnboardingPlacement =
  | 'top'
  | 'top-start'
  | 'top-end'
  | 'bottom'
  | 'bottom-start'
  | 'bottom-end'
  | 'left'
  | 'left-start'
  | 'left-end'
  | 'right'
  | 'right-start'
  | 'right-end';

export interface OnboardingStepInput {
  anchorId: string;
  title: string;
  description?: string;
  imageSrcDark?: string;
  imageSrcLight?: string;
  placement?: OnboardingPlacement;
  /** Fine-tune popover position relative to the anchor (px) */
  offset?: { x?: number; y?: number };
  /** Highlight the anchor element by cutting out the overlay. Pass `true` for defaults or an object to customize. */
  spotlight?: boolean | { padding?: number; borderRadius?: number };
  onEnter?: () => void;
}

export interface OnboardingStep extends OnboardingStepInput {
  id: string;
}

export interface OnboardingConfig {
  tourId: string;
  steps: OnboardingStepInput[];
}
