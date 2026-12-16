import { applyReactiveEnvelope, bandsFromFrequencyData } from './fft';
import type { FftBands, ReactivePreset } from './types';

/**
 * 렌더러용 오디오 재생 + (모드3) FFT 분석.
 * HTMLAudioElement + Web Audio AnalyserNode.
 */
export class AudioPlaybackEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private objectUrl: string | null = null;
  private raf = 0;
  private lastTs = 0;
  private prevLevel = 0;
  private onFrame:
    | ((info: {
        currentTime: number;
        bands: FftBands;
        level: number;
        open: boolean;
      }) => void)
    | null = null;
  private preset: ReactivePreset | null = null;
  private fftEnabled = false;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.crossOrigin = 'anonymous';
  }

  get element(): HTMLAudioElement {
    return this.audio;
  }

  async loadArrayBuffer(buffer: ArrayBuffer, mime = 'audio/mpeg'): Promise<void> {
    this.revokeUrl();
    const blob = new Blob([buffer], { type: mime });
    this.objectUrl = URL.createObjectURL(blob);
    this.audio.src = this.objectUrl;
    await new Promise<void>((resolve, reject) => {
      const ok = () => {
        cleanup();
        resolve();
      };
      const err = () => {
        cleanup();
        reject(new Error('음원을 불러오지 못했습니다.'));
      };
      const cleanup = () => {
        this.audio.removeEventListener('canplay', ok);
        this.audio.removeEventListener('error', err);
      };
      this.audio.addEventListener('canplay', ok);
      this.audio.addEventListener('error', err);
      this.audio.load();
    });
    this.ensureGraph();
  }

  private ensureGraph() {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.source = this.ctx.createMediaElementSource(this.audio);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    // 0.8은 스펙트럼이 너무 느림 → 0.4로 소리에 더 빠르게 따라감
    this.analyser.smoothingTimeConstant = 0.4;
    this.source.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  setPlaybackRate(rate: number) {
    this.audio.playbackRate = rate;
  }

  seek(sec: number) {
    if (Number.isFinite(sec)) {
      this.audio.currentTime = Math.max(0, sec);
    }
  }

  async play() {
    this.ensureGraph();
    if (this.ctx?.state === 'suspended') await this.ctx.resume();
    await this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  get currentTime(): number {
    return this.audio.currentTime || 0;
  }

  get duration(): number {
    return this.audio.duration || 0;
  }

  get paused(): boolean {
    return this.audio.paused;
  }

  startClock(
    onFrame: (info: {
      currentTime: number;
      bands: FftBands;
      level: number;
      open: boolean;
    }) => void,
    opts?: { fft?: boolean; preset?: ReactivePreset | null },
  ) {
    this.onFrame = onFrame;
    this.fftEnabled = Boolean(opts?.fft);
    this.preset = opts?.preset ?? null;
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      let bands: FftBands = { low: 0, mid: 0, high: 0 };
      let level = this.prevLevel;
      let open = false;
      if (this.fftEnabled && this.analyser && this.ctx && this.preset) {
        const data = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.getByteFrequencyData(data);
        bands = bandsFromFrequencyData(
          data,
          this.ctx.sampleRate,
          this.analyser.fftSize,
        );
        const env = applyReactiveEnvelope(bands, this.preset, this.prevLevel, dt);
        level = env.level;
        open = env.open;
        this.prevLevel = level;
      }
      this.onFrame?.({
        currentTime: this.audio.currentTime || 0,
        bands,
        level,
        open,
      });
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }

  setFftOptions(opts: { fft?: boolean; preset?: ReactivePreset | null }) {
    if (opts.fft !== undefined) this.fftEnabled = opts.fft;
    if (opts.preset !== undefined) this.preset = opts.preset;
  }

  stopClock() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private revokeUrl() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  dispose() {
    this.stopClock();
    this.pause();
    this.revokeUrl();
    void this.ctx?.close();
    this.ctx = null;
    this.source = null;
    this.analyser = null;
  }
}

export function mimeFromFileName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}
