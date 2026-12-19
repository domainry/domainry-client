import { t } from '@lingui/core/macro';

import managerEntryDark from '@/assets/onboarding/manager-tour-entry-dark.png';
import managerEntryLight from '@/assets/onboarding/manager-tour-entry-light.png';

import type { OnboardingConfig } from './types';

export const MANAGER_ENTRY_TOUR_ID = 'manager-entry-tour';

export function getManagerEntryTourConfig(): OnboardingConfig {
  return {
    tourId: MANAGER_ENTRY_TOUR_ID,
    steps: [
      {
        anchorId: 'manager-entry',
        title: t`Verdent Manager`,
        description: t`Let your Manager handle everything for you.`,
        imageSrcDark: managerEntryDark,
        imageSrcLight: managerEntryLight,
        placement: 'left-end',
        offset: { y: 55 },
      },
    ],
  };
}
