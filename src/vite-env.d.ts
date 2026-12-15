/// <reference types="vite/client" />

declare global {
  interface Window {
    aiLighting?: {
      openSetupWindow: () => Promise<void>;
      getBackendStatus: () => Promise<{
        artnet: boolean;
        osc: boolean;
        http: boolean;
      }>;
    };
  }
}

export {};
