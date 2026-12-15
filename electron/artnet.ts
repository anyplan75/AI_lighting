/**
 * Art-Net UDP 6454 송출 스텁 (Stage 1).
 * Stage 2에서 실제 Universe 패킷 조립·실패킷 재송출을 구현한다.
 */
export interface ArtNetSender {
  start(): Promise<void>;
  stop(): Promise<void>;
  /** universe 0-based, data 길이 512 이하 */
  sendUniverse(universe: number, data: Uint8Array): void;
  readonly running: boolean;
}

export function createArtNetSender(host = '127.0.0.1'): ArtNetSender {
  let running = false;
  return {
    get running() {
      return running;
    },
    async start() {
      running = true;
      console.log(`[Art-Net stub] start → ${host}:6454 (Stage1 stub)`);
    },
    async stop() {
      running = false;
      console.log('[Art-Net stub] stop');
    },
    sendUniverse(universe, data) {
      if (!running) return;
      // Stage1: 실제 UDP 미송출. 길이·유니버스만 로그 가능 상태로 둔다.
      void universe;
      void data;
    },
  };
}
