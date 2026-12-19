import type { Preview, Decorator } from '@storybook/react';
import { useEffect, type ReactNode } from 'react';
import { VerdentDesignProvider } from '../src';
import './tailwind.css';

function ThemeWrapper({ theme, children }: { theme: string; children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <div className={`sb-wrapper ${theme === 'dark' ? 'dark bg-gray-900' : 'bg-white'}`}>
      <VerdentDesignProvider>{children}</VerdentDesignProvider>
    </div>
  );
}

const withTheme: Decorator = (Story, context) => {
  const theme = context.globals.theme || 'light';
  return (
    <ThemeWrapper theme={theme}>
      <Story />
    </ThemeWrapper>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: 'Global theme for components',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', icon: 'sun', title: 'Light' },
          { value: 'dark', icon: 'moon', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
  },
};

export default preview;
