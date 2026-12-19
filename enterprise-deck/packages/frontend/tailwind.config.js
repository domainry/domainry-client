import designTailwindConfig from '@verdent/design/tailwind';

export default {
  presets: [designTailwindConfig],
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{css,js,ts,jsx,tsx}',
    '../app-shared-ui/src/**/*.{css,js,ts,jsx,tsx}',
    ...designTailwindConfig.content,
  ],
  theme: {
    extend: {},
  },
};
