declare module '*.svg' {
  const content: string;
  export default content;
}

declare module '*.png' {
  const content: string;
  export default content;
}

declare module '*.jpg' {
  const content: string;
  export default content;
}

declare module '*.jpeg' {
  const content: string;
  export default content;
}

declare module '*.webp' {
  const content: string;
  export default content;
}

declare module '*.po' {
  export const messages: Record<string, string>;
}

declare module 'qrcode' {
  export interface QRCodeToDataUrlOptions {
    margin?: number;
    width?: number;
    errorCorrectionLevel?:
      | 'low'
      | 'medium'
      | 'quartile'
      | 'high'
      | 'L'
      | 'M'
      | 'Q'
      | 'H';
    color?: {
      dark?: string;
      light?: string;
    };
  }

  const qrcode: {
    toDataURL(text: string, options?: QRCodeToDataUrlOptions): Promise<string>;
  };

  export default qrcode;
}

// Electron 预加载脚本的全局对象 (仅在 Electron 环境可用)
declare global {
  interface Window {
    verdentBridge?: {
      getPathForFile: (file: File) => string | null;
    };
    verdentIPC?: {
      invoke: (channel: string, ...args: never[]) => Promise<never>;
    };
    verdentEvent?: {
      on: (eventName: string, callback: (...args: never[]) => void) => () => void;
      removeAllListeners: (eventName: string) => void;
      eventNames: () => string[];
    };
    rendererRPC?: {
      registerHandlers: (handlers: unknown) => void;
    };
  }
}

