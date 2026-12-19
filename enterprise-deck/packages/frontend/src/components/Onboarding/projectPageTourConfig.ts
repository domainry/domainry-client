import { t } from '@lingui/core/macro';

import projectTourByokDarkImg from '@/assets/onboarding/project-tour-byok-dark.png';
import projectTourByokLightImg from '@/assets/onboarding/project-tour-byok-light.png';
import projectTourEcoDarkImg from '@/assets/onboarding/project-tour-eco-dark.png';
import projectTourEcoLightImg from '@/assets/onboarding/project-tour-eco-light.png';

import workspacesImg from '@/assets/onboarding/home-tour-workspaces.png';
import workspacesImgLight from '@/assets/onboarding/home-tour-workspaces-light.png';

import type { OnboardingConfig } from './types';

export const PROJECT_PAGE_FIRST_TOUR_ID = 'project-page-first-tour';
export const PROJECT_PAGE_FEATURE_TOUR_ID = 'project-page-feature-tour';

export function getProjectPageFirstTourConfig(): OnboardingConfig {
  return {
    tourId: PROJECT_PAGE_FIRST_TOUR_ID,
    steps: [
      {
        anchorId: 'project-create-workspace',
        title: t`Workspaces`,
        description: t`Create workspaces to run tasks in parallel.`,
        imageSrcDark: workspacesImg,
        imageSrcLight: workspacesImgLight,
        placement: 'bottom',
      },
    ],
  };
}

export function getProjectPageFeatureTourConfig(): OnboardingConfig {
  return {
    tourId: PROJECT_PAGE_FEATURE_TOUR_ID,
    steps: [
      {
        anchorId: 'project-model-selector',
        title: t`Eco Mode`,
        description: t`Keep working without spending credits.`,
        imageSrcDark: projectTourEcoDarkImg,
        imageSrcLight: projectTourEcoLightImg,
        placement: 'top',
      },
      {
        anchorId: 'project-model-selector',
        title: t`Custom API key`,
        description: t`Support custom API key configuration.`,
        imageSrcDark: projectTourByokDarkImg,
        imageSrcLight: projectTourByokLightImg,
        placement: 'top',
      },
    ],
  };
}
