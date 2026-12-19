import { LogoDarkIcon, LogoLightIcon } from '@verdent/design/icons';
import { useTheme } from '../ThemeContext';

export const Logo = () => {
  const { theme } = useTheme();

  return theme === 'dark' ? (
    <LogoDarkIcon width={130} height={41} />
  ) : (
    <LogoLightIcon width={130} height={45} />
  );
};
