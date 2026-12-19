import { ipcService } from '@/services/IPCService';
import React, { useEffect, useState } from 'react';
import { isWindows } from '../../utils/platform';
import { GPUContext, GPUContextType } from './context';

interface GpuInfo {
  isLowEndGpu: boolean;
  isInitialized: boolean;
}

export const GPUProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [gpuInfo, setGpuInfo] = useState<GpuInfo>({
    isLowEndGpu: true,
    isInitialized: false,
  });
  useEffect(() => {
    const initGpuInfo = async (): Promise<void> => {
      if (!isWindows()) return;
      if (gpuInfo.isInitialized) return;

      try {
        const { isLowEndGpu } = await ipcService.client.getGpuInfo();
        setGpuInfo({
          isLowEndGpu: isLowEndGpu ?? true,
          isInitialized: true,
        });
      } catch {
        setGpuInfo({
          isLowEndGpu: true,
          isInitialized: true,
        });
      }
    };

    initGpuInfo();
  }, [gpuInfo.isInitialized]);

  useEffect(() => {
    if (isWindows() && gpuInfo.isLowEndGpu) {
      document.documentElement.classList.add('low-gpu');
    } else {
      document.documentElement.classList.remove('low-gpu');
    }
  }, [gpuInfo.isLowEndGpu]);

  const isLowEndGpu = gpuInfo.isLowEndGpu;

  const shouldUseBackdropFilter = !(isWindows() && gpuInfo.isLowEndGpu);

  const contextValue: GPUContextType = {
    gpuInfo,
    shouldUseBackdropFilter,
    isLowEndGpu,
  };

  return <GPUContext.Provider value={contextValue}>{children}</GPUContext.Provider>;
};
