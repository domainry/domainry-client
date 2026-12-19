import { HeroUIProvider } from '@heroui/react';
import type { ReactNode } from 'react';

export interface VerdentDesignProviderProps {
  children: ReactNode;
  locale?: string;
}

export function VerdentDesignProvider({ children, locale }: VerdentDesignProviderProps) {
  return <HeroUIProvider locale={locale}>{children}</HeroUIProvider>;
}
