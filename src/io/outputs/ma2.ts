import type { AdapterStatus, Ma2OutputProfile } from '../types';

export interface Ma2CommandResult {
  ok: boolean;
  command: string;
  detail: string;
}

/**
 * grandMA2 아웃풋 슬롯.
 * Telnet 명령 큐, OSC 송신 페이로드, MIDI·Timecode 경로를 실체화한다.
 * 비밀번호는 인자/환경에서만 받고 저장·로그에 남기지 않는다.
 */
export class Ma2OutputAdapter {
  private profile: Ma2OutputProfile;
  private running = false;
  private lastEventAt: number | null = null;
  private detail = 'idle';
  private telnetQueue: string[] = [];
  private oscQueue: Array<{ address: string; args: Array<number | string> }> =
    [];
  private midiQueue: Array<{ note: number; velocity: number }> = [];

  constructor(profile: Ma2OutputProfile) {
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

  updateProfile(profile: Ma2OutputProfile) {
    const was = this.running;
    if (was) this.disconnect();
    this.profile = { ...profile };
    if (was && profile.enabled) this.connect();
  }

  connect(): void {
    this.running = true;
    if (this.profile.transport === 'telnet') {
      // 로그인 시퀀스 예약 (비밀번호는 enqueueLogin에서만)
      this.detail = `Telnet ${this.profile.host}:${this.profile.telnetPort}`;
    } else if (this.profile.transport === 'osc') {
      this.detail = `OSC → ${this.profile.host}:${this.profile.oscPort}`;
    } else if (this.profile.transport === 'midi') {
      this.detail = `MIDI (${this.profile.midiPortName || 'virtual'})`;
    } else {
      this.detail = `Timecode (${this.profile.timecodeDevice || 'soft'})`;
    }
    this.touch();
  }

  disconnect(): void {
    this.running = false;
    this.telnetQueue = [];
    this.oscQueue = [];
    this.midiQueue = [];
    this.detail = 'disconnected';
    this.touch();
  }

  /** Telnet 로그인 — password는 호출 측 secrets에서만 */
  enqueueLogin(password: string): Ma2CommandResult {
    if (!this.running || this.profile.transport !== 'telnet') {
      return { ok: false, command: 'login', detail: 'telnet not active' };
    }
    const user = this.profile.user || 'administrator';
    // MA2 telnet: Login user password
    this.telnetQueue.push(`Login ${user} ${password}`);
    this.detail = `login queued (${user})`;
    this.touch();
    return { ok: true, command: 'Login', detail: 'queued' };
  }

  gotoCue(cueList: number, cue: number | string): Ma2CommandResult {
    if (!this.running) {
      return { ok: false, command: 'goto', detail: 'not connected' };
    }
    const cmd = `Goto Cue ${cueList} ${cue}`;
    if (this.profile.transport === 'telnet') {
      this.telnetQueue.push(cmd);
      this.detail = cmd;
      this.touch();
      return { ok: true, command: cmd, detail: 'telnet queued' };
    }
    if (this.profile.transport === 'osc') {
      this.oscQueue.push({
        address: '/cmd',
        args: [cmd],
      });
      this.detail = `OSC ${cmd}`;
      this.touch();
      return { ok: true, command: cmd, detail: 'osc queued' };
    }
    if (this.profile.transport === 'midi') {
      const note = Math.max(0, Math.min(127, Number(cue) || 0));
      this.midiQueue.push({ note, velocity: 127 });
      this.detail = `MIDI cue note ${note}`;
      this.touch();
      return { ok: true, command: cmd, detail: 'midi queued' };
    }
    this.detail = `TC arm ${cmd}`;
    this.touch();
    return { ok: true, command: cmd, detail: 'timecode armed' };
  }

  setGrandMaster(percent: number): Ma2CommandResult {
    if (!this.running) {
      return { ok: false, command: 'gm', detail: 'not connected' };
    }
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    const cmd = `Master 2.1 At ${p}`;
    if (this.profile.transport === 'telnet') {
      this.telnetQueue.push(cmd);
    } else if (this.profile.transport === 'osc') {
      this.oscQueue.push({ address: '/cmd', args: [cmd] });
    } else {
      this.detail = `GM ${p}% (${this.profile.transport})`;
      this.touch();
      return { ok: true, command: cmd, detail: this.detail };
    }
    this.detail = cmd;
    this.touch();
    return { ok: true, command: cmd, detail: 'queued' };
  }

  handleTimecode(sec: number) {
    if (!this.running || this.profile.transport !== 'timecode') return;
    this.detail = `TC ${sec.toFixed(2)}s`;
    this.touch();
  }

  drainTelnet(): string[] {
    const q = this.telnetQueue;
    this.telnetQueue = [];
    return q;
  }

  drainOsc(): Array<{ address: string; args: Array<number | string> }> {
    const q = this.oscQueue;
    this.oscQueue = [];
    return q;
  }

  drainMidi(): Array<{ note: number; velocity: number }> {
    const q = this.midiQueue;
    this.midiQueue = [];
    return q;
  }

  /** 메인 프로세스가 Telnet 소켓으로 보낼 때 호스트 정보 */
  getTelnetEndpoint(): { host: string; port: number } {
    return { host: this.profile.host, port: this.profile.telnetPort };
  }

  getOscEndpoint(): { host: string; port: number } {
    return { host: this.profile.host, port: this.profile.oscPort };
  }

  private touch() {
    this.lastEventAt = Date.now();
  }
}
