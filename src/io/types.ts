/** 외부 인풋·아웃풋 공통 타입 */

export type InputAdapterId = 'local-audio' | 'ableton' | 'resolume';

export type AbletonTransport = 'link' | 'osc' | 'midi';
export type ResolumeTransport = 'osc' | 'timecode' | 'dmx';

export interface AbletonInputProfile {
  id: string;
  name: string;
  transport: AbletonTransport;
  /** OSC 수신 포트 */
  oscPort: number;
  /** Link 피어 이름(표시용) — 네이티브 Link 없을 때 소프트웨어 비트클럭 */
  linkName: string;
  midiPortName: string;
  enabled: boolean;
}

export interface ResolumeInputProfile {
  id: string;
  name: string;
  transport: ResolumeTransport;
  oscPort: number;
  /** MTC/LTC 수신 표기용 장치명 */
  timecodeDevice: string;
  /** Art-Net DMX 인 수신 포트(기본 6454) */
  dmxListenPort: number;
  enabled: boolean;
}

export type TitanTransport = 'webapi' | 'midi' | 'timecode';
export type Ma2Transport = 'telnet' | 'osc' | 'midi' | 'timecode';

export interface TitanOutputProfile {
  id: string;
  name: string;
  transport: TitanTransport;
  /** WebAPI base URL — 비밀은 .env의 TITAN_HOST 등으로 주입 */
  baseUrl: string;
  midiPortName: string;
  timecodeDevice: string;
  enabled: boolean;
}

export interface Ma2OutputProfile {
  id: string;
  name: string;
  transport: Ma2Transport;
  host: string;
  telnetPort: number;
  oscPort: number;
  midiPortName: string;
  timecodeDevice: string;
  user: string;
  enabled: boolean;
}

export interface InputEvent {
  source: InputAdapterId;
  type: string;
  payload: Record<string, number | string | boolean>;
  at: number;
}

export interface AdapterStatus {
  id: string;
  kind: 'input' | 'output';
  connected: boolean;
  detail: string;
  lastEventAt: number | null;
}
