import { createContext } from 'react';

interface GpuInfo {
  isLowEndGpu: boolean;
  isInitialized: boolean;
}

export interface GPUContextType {
  gpuInfo: GpuInfo;
  shouldUseBackdropFilter: boolean;
  isLowEndGpu: boolean;
}

export const GPUContext = createContext<GPUContextType | undefined>(undefined);
