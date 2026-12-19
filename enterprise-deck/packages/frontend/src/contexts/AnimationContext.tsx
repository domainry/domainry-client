import { createContext, ReactNode, useContext } from 'react';

interface AnimationContextValue {
  enabled: boolean;
}

const AnimationContext = createContext<AnimationContextValue>({
  enabled: true,
});

interface AnimationProviderProps {
  children: ReactNode;
  enabled?: boolean;
}

export function AnimationProvider({ children, enabled = true }: AnimationProviderProps) {
  return <AnimationContext.Provider value={{ enabled }}>{children}</AnimationContext.Provider>;
}

export function useAnimationEnabled(): boolean {
  const context = useContext(AnimationContext);
  return context.enabled;
}
