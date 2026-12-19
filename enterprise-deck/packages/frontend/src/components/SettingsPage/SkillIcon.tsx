import { useService } from '@verdent/service-store-sdk';
import { useEffect, useState } from 'react';
import { ThemeStore } from '@/models/theme';
import defaultSkillIconDark from '@/assets/skill-default-icon-dark.png';
import defaultSkillIconLight from '@/assets/skill-default-icon-light.png';

interface SkillIconProps {
  iconDark?: string;
  iconLight?: string;
  previewSkillName?: string;
  className?: string;
}

export const SkillIcon = ({
  iconDark,
  iconLight,
  previewSkillName,
  className,
}: SkillIconProps) => {
  const themeStore = useService(ThemeStore);
  const isDark = themeStore.useStore(() => themeStore.isDarkMode());
  const previewIcon = import.meta.env.DEV
    ? `/skill-icons-preview/${previewSkillName}/icon-${isDark ? 'dark' : 'light'}.png`
    : undefined;
  const [previewFailed, setPreviewFailed] = useState(false);

  const currentIcon = isDark
    ? iconDark || defaultSkillIconDark
    : iconLight || defaultSkillIconLight;

  useEffect(() => {
    setPreviewFailed(false);
  }, [previewIcon]);

  const sizeClass = className || 'h-7 w-7';

  return (
    <img
      src={previewIcon && previewSkillName && !previewFailed ? previewIcon : currentIcon}
      alt=''
      className={`skill-card-icon ${sizeClass} flex-shrink-0 rounded-[4px] object-contain`}
      onError={() => setPreviewFailed(true)}
    />
  );
};
