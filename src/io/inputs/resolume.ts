import type { AdapterStatus, InputEvent, ResolumeInputProfile } from '../types';

export type ResolumeEventHandler = (event: InputEvent) => void;

/**
 * Resolume 인풋 어댑터.
 * - osc: composition/layer/clip 주소 파서
 * - timecode: HH:MM:SS:FF 문자열·초 단위 수신
 * - dmx: Art-Net DMX 인 버퍼 → 트리거 채널 감시
 */
export class ResolumeInputAdapter {
  private profile: ResolumeInputProfile;
  private handler: ResolumeEventHandler | null = null;
  private running = false;
  private lastEventAt: number | null = null;
  private detail = 'idle';
  private timecodeSec = 0;
  private lastDmx: Uint8Array | null = null;

  constructor(profile: ResolumeInputProfile) {
    this.profile = { ...profile };
  }

  getStatus(): AdapterStatus {
    return {
      id: this.profile.id,
      kind: 'input',
      connected: this.running,
      detail: this.detail,
      lastEventAt: this.lastEventAt,
    };
  }

  setHandler(handler: ResolumeEventHandler | null) {
    this.handler = handler;
  }

  updateProfile(profile: ResolumeInputProfile) {
    const was = this.running;
    if (was) this.stop();
    this.profile = { ...profile };
    if (was && profile.enabled) this.start();
  }

  start() {
    if (this.running) return;
    this.running = true;
    if (this.profile.transport === 'osc') {
      this.detail = `OSC wait :${this.profile.oscPort}`;
    } else if (this.profile.transport === 'timecode') {
      this.detail = `TC wait (${this.profile.timecodeDevice || 'any'})`;
    } else {
      this.detail = `DMX in :${this.profile.dmxListenPort}`;
    }
    this.emit('start', { transport: this.profile.transport });
  }

  stop() {
    // 이미 정지면 emit 금지 — useExternalInputs effect마다 stop()이 불려
    // setLastInputSummary → syncBridge.patch → applyShared → 프로파일 참조 갱신
    // → effect 재실행 무한 루프가 생기고 Live/Setup 클릭이 먹통이 된다.
    if (!this.running) return;
    this.running = false;
    this.detail = 'stopped';
    this.emit('stop', {});
  }

  handleOsc(address: string, args: Array<number | string>) {
    if (!this.running || this.profile.transport !== 'osc') return;

    if (address.startsWith('/composition/tempocontroller/tempo')) {
      const bpm = Number(args[0]);
      if (Number.isFinite(bpm)) {
        this.emit('tempo', { bpm });
        this.detail = `OSC tempo ${bpm}`;
      }
      return;
    }
    if (address.includes('/connect') || address.endsWith('/connected')) {
      this.emit('clip', {
        address,
        value: Number(args[0] ?? 1),
      });
      this.detail = `clip ${address}`;
      return;
    }
    if (address.includes('/opacity') || address.includes('/bypass')) {
      this.emit('layer', {
        address,
        value: Number(args[0] ?? 0),
      });
    }
  }

  /** "HH:MM:SS:FF" 또는 초(number) */
  handleTimecode(value: string | number, fps = 30) {
    if (!this.running || this.profile.transport !== 'timecode') return;
    let sec = 0;
    if (typeof value === 'number') {
      sec = value;
    } else {
      const parts = value.split(/[:;]/).map(Number);
      if (parts.length >= 4) {
        const [hh, mm, ss, ff] = parts;
        sec = hh! * 3600 + mm! * 60 + ss! + ff! / fps;
      }
    }
    this.timecodeSec = sec;
    this.emit('timecode', { sec: this.timecodeSec, raw: String(value) });
    this.detail = `TC ${this.timecodeSec.toFixed(2)}s`;
  }

  /** Art-Net으로 받은 DMX 유니버스 */
  handleDmxUniverse(universe: number, data: Uint8Array) {
    if (!this.running || this.profile.transport !== 'dmx') return;
    const prev = this.lastDmx;
    this.lastDmx = Uint8Array.from(data);
    // ch1 상승 에지 → 큐 트리거로 전달
    const ch1 = data[0] ?? 0;
    const prev1 = prev?.[0] ?? 0;
    if (ch1 >= 128 && prev1 < 128) {
      this.emit('dmx-trigger', { universe, channel: 1, value: ch1 });
    }
    this.emit('dmx', { universe, length: data.length, ch1 });
    this.detail = `DMX U${universe} ch1=${ch1}`;
  }

  getTimecodeSec(): number {
    return this.timecodeSec;
  }

  private emit(type: string, payload: Record<string, number | string | boolean>) {
    this.lastEventAt = Date.now();
    this.handler?.({
      source: 'resolume',
      type,
      payload,
      at: this.lastEventAt,
    });
  }
}
