import type { ProductBranding } from '@zcode/ui';

export const praxisBranding = {
  applicationName: 'Praxis Code',
  agentName: 'Praxis Code',
  cloudName: 'Praxis',
  logoUrl: './icon.svg',
  showEmptyStateMark: false,
  mark: {
    viewBox: '0 0 48 48',
    path: 'M7 13 19 6h12a12 12 0 0 1 0 24H20l6-8h5a4 4 0 0 0 0-8H19v21L7 42Z',
  },
} as const satisfies ProductBranding;
