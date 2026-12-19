import { t } from '@lingui/core/macro';

import modeSelectorImgDark from '@/assets/onboarding/workbench-tour-mode-selector-dark.png';
import modeSelectorImgLight from '@/assets/onboarding/workbench-tour-mode-selector-light.png';

import type { OnboardingConfig } from './types';

export const WORKBENCH_FIRST_TOUR_ID = 'workbench-mode-tour';

function getWorkbenchFirstTourConfig(): OnboardingConfig {
  return {
    tourId: WORKBENCH_FIRST_TOUR_ID,
    steps: [
      {
        anchorId: 'project-model-selector',
        title: t`Modes, not models`,
        description: t`We pick models for you. Just choose a mode. Free and Eco never use credits.`,
        imageSrcDark: modeSelectorImgDark,
        imageSrcLight: modeSelectorImgLight,
        placement: 'top',
        spotlight: { padding: 5, borderRadius: 13 },
      },
    ],
  };
}

export function getWorkbenchTourConfigs(): OnboardingConfig[] {
  return [getWorkbenchFirstTourConfig()];
}
