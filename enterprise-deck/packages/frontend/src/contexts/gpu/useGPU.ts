import { useContext } from 'react';
import { GPUContext, GPUContextType } from './context';

export const useGPU = (): GPUContextType => {
  const context = useContext(GPUContext);
  if (!context) {
    throw new Error('useGPU must be used within a GPUProvider');
  }
  return context;
};
