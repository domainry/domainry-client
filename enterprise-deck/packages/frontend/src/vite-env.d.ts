/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TRPC_DEBUG_HTTP_PATHS?: string;
}

declare module '*?worker' {
  const workerConstructor: {
    new (): Worker;
  };
  export default workerConstructor;
}
