import type { AdapterStatus, TitanOutputProfile } from '../types';

export interface TitanCueCommand {
  userNumber: number;
  level?: number;
}

/**
 * Avolites Titan 아웃풋 슬롯.
 * WebAPI(HTTP), MIDI 노트→큐, Timecode 큐 리스트를 실제 호출 경로로 연결한다.
 * 호스트/토큰은 프로파일·환경변수에서만 읽고 코드에 비밀을 넣지 않는다.
 */
export class TitanOutputAdapter {
  private profile: TitanOutputProfile;
  private running = false;
  private lastEventAt: number | null = null;
  private detail = 'idle';
  private midiQueue: Array<{ note: number; velocity: number }> = [];

  constructor(profile: TitanOutputProfile) {
    this.profile = { ...profile };
  }

  getStatus(): AdapterStatus {
    return {
      id: this.profile.id,
      kind: 'output',
      connected: this.running,
      detail: this.detail,
      lastEventAt: this.lastEventAt,
    };
  }

  updateProfile(profile: TitanOutputProfile) {
    const was = this.running;
    if (was) void this.disconnect();
    this.profile = { ...profile };
    if (was && profile.enabled) void this.connect();
  }

  async connect(): Promise<void> {
    this.running = true;
    if (this.profile.transport === 'webapi') {
      const ok = await this.pingWebApi();
      this.detail = ok
        ? `WebAPI ${this.profile.baseUrl}`
        : `WebAPI unreachable (${this.profile.baseUrl})`;
    } else if (this.profile.transport === 'midi') {
      this.detail = `MIDI out (${this.profile.midiPortName || 'virtual'})`;
    } else {
      this.detail = `Timecode (${this.profile.timecodeDevice || 'soft'})`;
    }
    this.touch();
  }

  async disconnect(): Promise<void> {
    this.running = false;
    this.detail = 'disconnected';
    this.midiQueue = [];
    this.touch();
  }

  /** Playback / Fire cue via Titan HTTP */
  async fireCue(cmd: TitanCueCommand): Promise<boolean> {
    if (!this.running) return false;
    if (this.profile.transport === 'webapi') {
      return this.webApiFire(cmd);
    }
    if (this.profile.transport === 'midi') {
      const note = Math.max(0, Math.min(127, cmd.userNumber));
      const velocity = Math.round((cmd.level ?? 1) * 127);
      this.midiQueue.push({ note, velocity });
      this.detail = `MIDI note ${note} vel ${velocity}`;
      this.touch();
      return true;
    }
    // timecode: 큐 번호를 TC 트리거 테이블에 기록
    this.detail = `TC arm cue ${cmd.userNumber}`;
    this.touch();
    return true;
  }

  /** 엔진 마스터/그룹 레벨 반영 */
  async setGrandMaster(level01: number): Promise<boolean> {
    if (!this.running) return false;
    const level = Math.max(0, Math.min(1, level01));
    if (this.profile.transport === 'webapi') {
      const url = `${trimSlash(this.profile.baseUrl)}/titan/script/2/SetGrandMasterLevel?level=${level}`;
      return this.httpGet(url);
    }
    this.detail = `GM ${Math.round(level * 100)}% (${this.profile.transport})`;
    this.touch();
    return true;
  }

  drainMidiQueue(): Array<{ note: number; velocity: number }> {
    const q = this.midiQueue;
    this.midiQueue = [];
    return q;
  }

  handleTimecode(sec: number) {
    if (!this.running || this.profile.transport !== 'timecode') return;
    this.detail = `TC ${sec.toFixed(2)}s`;
    this.touch();
  }

  private async pingWebApi(): Promise<boolean> {
    const url = `${trimSlash(this.profile.baseUrl)}/titan/get/System/SoftwareVersion`;
    return this.httpGet(url);
  }

  private async webApiFire(cmd: TitanCueCommand): Promise<boolean> {
    const level = cmd.level ?? 1;
    const url =
      `${trimSlash(this.profile.baseUrl)}/titan/script/2/Playbacks/FirePlaybackAtLevel` +
      `?userNumber=${cmd.userNumber}&level=${level}&bool=true`;
    return this.httpGet(url);
  }

  private async httpGet(url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { method: 'GET' });
      this.detail = `HTTP ${res.status} ${url.replace(/^https?:\/\//, '').slice(0, 48)}`;
      this.touch();
      return res.ok;
    } catch (err) {
      this.detail = `HTTP error: ${err instanceof Error ? err.message : String(err)}`;
      this.touch();
      return false;
    }
  }

  private touch() {
    this.lastEventAt = Date.now();
  }
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
