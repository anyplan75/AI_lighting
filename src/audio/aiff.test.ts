import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiffToWav, prepareAudioForDecode } from './aiff';

/** 16비트 모노 샘플짜리 PCM AIFF */
function tinyAiff(samples: number[], little = false): ArrayBuffer {
  const frames = samples.length;
  const ssndSize = 8 + frames * 2;
  const commSize = little ? 24 : 18;
  const formSize =
    4 + 8 + commSize + (commSize % 2) + 8 + ssndSize + (ssndSize % 2);
  const buf = new ArrayBuffer(8 + formSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  write(bytes, 0, 'FORM');
  view.setUint32(4, formSize);
  write(bytes, 8, little ? 'AIFC' : 'AIFF');
  write(bytes, 12, 'COMM');
  view.setUint32(16, commSize);
  view.setUint16(20, 1);
  view.setUint32(22, frames);
  view.setUint16(26, 16);
  // 8000 Hz extended
  view.setUint16(28, 0x400b);
  view.setUint32(30, 0xfa000000);
  view.setUint32(34, 0);
  let at = 20 + commSize + (commSize % 2);
  if (little) {
    write(bytes, 38, 'sowt');
    bytes[42] = 0;
  }
  write(bytes, at, 'SSND');
  view.setUint32(at + 4, ssndSize);
  view.setUint32(at + 8, 0);
  view.setUint32(at + 12, 0);
  samples.forEach((sample, i) => {
    if (little) view.setInt16(at + 16 + i * 2, sample, true);
    else view.setInt16(at + 16 + i * 2, sample, false);
  });
  return buf;
}

function write(bytes: Uint8Array, at: number, text: string) {
  for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i);
}

describe('aiff', () => {
  it('빅엔디안 AIFF를 리틀엔디안 WAV로 바꾼다', () => {
    const wav = aiffToWav(tinyAiff([0x1234, -2]));
    const view = new DataView(wav);
    const text = (at: number) =>
      String.fromCharCode(
        view.getUint8(at),
        view.getUint8(at + 1),
        view.getUint8(at + 2),
        view.getUint8(at + 3),
      );
    expect(text(0)).toBe('RIFF');
    expect(text(8)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getInt16(44, true)).toBe(0x1234);
    expect(view.getInt16(46, true)).toBe(-2);
  });

  it('sowt AIFC는 샘플 순서를 유지한다', () => {
    const wav = aiffToWav(tinyAiff([1000], true));
    expect(new DataView(wav).getInt16(44, true)).toBe(1000);
  });

  it('애플이 만든 PCM AIFF도 WAV 헤더가 된다', () => {
    let raw: Buffer;
    try {
      raw = readFileSync('/tmp/ailighting-tone-af.aiff');
    } catch {
      return;
    }
    const copy = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    if (!(copy instanceof ArrayBuffer)) return;
    const wav = aiffToWav(copy);
    const view = new DataView(wav);
    expect(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16);
  });

  it('WAV는 변환하지 않는다', () => {
    const wav = aiffToWav(tinyAiff([1]));
    const prepared = prepareAudioForDecode(wav, 'tone.wav');
    expect(prepared.data).toBe(wav);
  });
});
