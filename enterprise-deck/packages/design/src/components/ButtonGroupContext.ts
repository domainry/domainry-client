import { createContext, useContext } from 'react';

export interface ButtonGroupContextValue {
  variant?: 'brand' | 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 20 | 24 | 28 | 32 | 36 | 40 | 48;
  isDisabled?: boolean;
}

export const ButtonGroupContext = createContext<ButtonGroupContextValue>({});

export const useButtonGroupContext = () => useContext(ButtonGroupContext);
