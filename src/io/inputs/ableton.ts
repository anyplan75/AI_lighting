import type { AbletonInputProfile, AdapterStatus, InputEvent } from '../types';

export type AbletonEventHandler = (event: InputEvent) => void;

/**
 * Ableton 인풋 어댑터.
 * - link: 소프트웨어 비트클럭(네이티브 Link 모듈 없을 때 동일 API로 동작)
 * - osc: /live/tempo, /live/beat 등 수신 핸들러
 * - midi: MIDI Clock(0xF8)·Start/Stop 파서
 */
export class AbletonInputAdapter {
  private profile: AbletonInputProfile;
  private handler: AbletonEventHandler | null = null;
  private running = false;
  private linkTimer: ReturnType<typeof setInterval> | null = null;
  private bpm = 120;
  private beat = 0;
  private lastEventAt: number | null = null;
  private detail = 'idle';

  constructor(profile: AbletonInputProfile) {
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

  setHandler(handler: AbletonEventHandler | null) {
    this.handler = handler;
  }

  updateProfile(profile: AbletonInputProfile) {
    const was = this.running;
    if (was) this.stop();
    this.profile = { ...profile };
    if (was && profile.enabled) this.start();
  }

  start() {
    if (this.running) return;
    this.running = true;
    if (this.profile.transport === 'link') {
      this.startLinkClock();
      this.detail = `Link clock @${this.bpm}bpm (${this.profile.linkName})`;
    } else if (this.profile.transport === 'osc') {
      this.detail = `OSC wait :${this.profile.oscPort}`;
    } else {
      this.detail = `MIDI wait (${this.profile.midiPortName || 'default'})`;
    }
    this.emit('start', { transport: this.profile.transport });
  }

  stop() {
    // 이미 정지면 emit 금지 — Resolume과 동일한 sync 스탬피드 방지
    if (!this.running) return;
    this.running = false;
    if (this.linkTimer) {
      clearInterval(this.linkTimer);
      this.linkTimer = null;
    }
    this.detail = 'stopped';
    this.emit('stop', {});
  }

  /** 메인 프로세스 OSC 수신에서 호출 */
  handleOsc(address: string, args: Array<number | string>) {
    if (!this.running || this.profile.transport !== 'osc') return;
    if (address === '/live/tempo' || address === '/tempo') {
      const tempo = Number(args[0]);
      if (Number.isFinite(tempo) && tempo > 0) {
        this.bpm = tempo;
        this.emit('tempo', { bpm: this.bpm });
        this.detail = `OSC tempo ${this.bpm}`;
      }
      return;
    }
    if (address === '/live/beat' || address === '/beat') {
      const beat = Number(args[0]);
      if (Number.isFinite(beat)) {
        this.beat = beat;
        this.emit('beat', { beat: this.beat, bpm: this.bpm });
      }
      return;
    }
    if (address === '/live/play' || address === '/play') {
      this.emit('play', { playing: Boolean(args[0] ?? true) });
    }
  }

  /** MIDI 바이트 스트림 조각 */
  handleMidiBytes(bytes: Uint8Array) {
    if (!this.running || this.profile.transport !== 'midi') return;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]!;
      if (b === 0xf8) {
        // 24 clocks per quarter
        this.beat += 1 / 24;
        this.emit('clock', { beat: this.beat });
        this.detail = `MIDI clock beat ${this.beat.toFixed(2)}`;
      } else if (b === 0xfa) {
        this.beat = 0;
        this.emit('play', { playing: true });
      } else if (b === 0xfc) {
        this.emit('play', { playing: false });
      }
    }
  }

  setLinkBpm(bpm: number) {
    if (!Number.isFinite(bpm) || bpm <= 0) return;
    this.bpm = bpm;
    if (this.profile.transport === 'link' && this.running) {
      this.restartLinkClock();
      this.emit('tempo', { bpm: this.bpm });
    }
  }

  getBpm(): number {
    return this.bpm;
  }

  private startLinkClock() {
    this.restartLinkClock();
  }

  private restartLinkClock() {
    if (this.linkTimer) clearInterval(this.linkTimer);
    const intervalMs = (60_000 / this.bpm) / 4; // 16분음표
    this.linkTimer = setInterval(() => {
      if (!this.running) return;
      this.beat += 0.25;
      this.emit('beat', { beat: this.beat, bpm: this.bpm, link: true });
      this.detail = `Link @${this.bpm} beat ${this.beat.toFixed(2)}`;
    }, intervalMs);
  }

  private emit(type: string, payload: Record<string, number | string | boolean>) {
    this.lastEventAt = Date.now();
    this.handler?.({
      source: 'ableton',
      type,
      payload,
      at: this.lastEventAt,
    });
  }
}
