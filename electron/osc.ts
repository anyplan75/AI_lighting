/**
 * OSC 수신/송신 스텁 (Stage 1).
 * BPM·외부 트리거 연동은 이후 단계에서 구현한다.
 */
export interface OscBridge {
  start(port?: number): Promise<void>;
  stop(): Promise<void>;
  send(address: string, args: Array<number | string>): void;
  readonly running: boolean;
}

export function createOscBridge(): OscBridge {
  let running = false;
  return {
    get running() {
      return running;
    },
    async start(port = 9000) {
      running = true;
      console.log(`[OSC stub] listen :${port} (Stage1 stub)`);
    },
    async stop() {
      running = false;
      console.log('[OSC stub] stop');
    },
    send(address, args) {
      if (!running) return;
      void address;
      void args;
    },
  };
}
