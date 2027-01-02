/** AIFF/AIFC PCM을 이 Electron이 재생할 수 있는 WAV로 바꾼다. */

const AIFF_EXTS = ['.aif', '.aiff', '.aifc'];

export function isAiffFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return AIFF_EXTS.some((ext) => lower.endsWith(ext));
}

export function looksLikeAiff(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const form = readId(view, 8);
  return readId(view, 0) === 'FORM' && (form === 'AIFF' || form === 'AIFC');
}

/**
 * AIFF이면 WAV 바이트를 돌려주고, 아니면 원본을 그대로 둔다.
 * 압축 AIFC는 한국어 오류를 낸다.
 */
export function prepareAudioForDecode(
  buffer: ArrayBuffer,
  fileName: string,
): { data: ArrayBuffer; mime: string } {
  if (!isAiffFileName(fileName) && !looksLikeAiff(buffer)) {
    return { data: buffer, mime: '' };
  }
  return { data: aiffToWav(buffer), mime: 'audio/wav' };
}

export function aiffToWav(buffer: ArrayBuffer): ArrayBuffer {
  if (!looksLikeAiff(buffer)) {
    throw new Error('AIFF 파일이 아닙니다.');
  }
  const view = new DataView(buffer);
  const form = readId(view, 8);
  let offset = 12;
  let channels = 0;
  let frames = 0;
  let bits = 0;
  let sampleRate = 0;
  let compression = form === 'AIFC' ? '' : 'NONE';
  let sound: Uint8Array | null = null;

  while (offset + 8 <= buffer.byteLength) {
    const id = readId(view, offset);
    const size = view.getUint32(offset + 4);
    const dataAt = offset + 8;
    if (dataAt + size > buffer.byteLength) {
      throw new Error('AIFF 파일 구조가 올바르지 않습니다.');
    }
    if (id === 'COMM') {
      if (size < 18) throw new Error('AIFF 파일 구조가 올바르지 않습니다.');
      channels = view.getUint16(dataAt);
      frames = view.getUint32(dataAt + 2);
      bits = view.getUint16(dataAt + 6);
      sampleRate = Math.round(readExtended80(view, dataAt + 8));
      if (form === 'AIFC') {
        if (size < 22) throw new Error('AIFF 파일 구조가 올바르지 않습니다.');
        compression = readId(view, dataAt + 18);
      }
    } else if (id === 'SSND') {
      if (size < 8) throw new Error('AIFF 파일 구조가 올바르지 않습니다.');
      const soundOffset = view.getUint32(dataAt);
      const start = dataAt + 8 + soundOffset;
      const end = dataAt + size;
      if (start > end) throw new Error('AIFF 파일 구조가 올바르지 않습니다.');
      sound = new Uint8Array(buffer, start, end - start);
    }
    offset = dataAt + size + (size % 2);
  }

  if (!channels || !frames || !bits || !sampleRate || !sound) {
    throw new Error('AIFF 파일에 소리 데이터가 없습니다.');
  }
  const codec = compression || 'NONE';
  if (
    codec !== 'NONE' &&
    codec !== 'twos' &&
    codec !== 'sowt' &&
    codec !== 'raw '
  ) {
    throw new Error('압축된 AIFF는 지원하지 않습니다. PCM AIFF로 저장해 주세요.');
  }
  if (bits !== 8 && bits !== 16 && bits !== 24 && bits !== 32) {
    throw new Error('이 AIFF 비트 깊이는 지원하지 않습니다.');
  }

  const bytesPerSample = bits / 8;
  const needed = frames * channels * bytesPerSample;
  if (sound.byteLength < needed) {
    throw new Error('AIFF 파일에 소리 데이터가 없습니다.');
  }

  const pcm = new Uint8Array(needed);
  const little = codec === 'sowt';
  for (let i = 0; i < needed; i += bytesPerSample) {
    if (bits === 8) {
      // AIFF 8비트는 부호 있음, WAV 8비트는 부호 없음. raw만 이미 부호 없음.
      pcm[i] = codec === 'raw ' ? sound[i]! : (sound[i]! + 128) & 0xff;
      continue;
    }
    if (little) {
      pcm.set(sound.subarray(i, i + bytesPerSample), i);
      continue;
    }
    for (let b = 0; b < bytesPerSample; b++) {
      pcm[i + b] = sound[i + (bytesPerSample - 1 - b)]!;
    }
  }

  return wrapWav(pcm, channels, sampleRate, bits);
}

function wrapWav(
  pcm: Uint8Array,
  channels: number,
  sampleRate: number,
  bits: number,
): ArrayBuffer {
  const blockAlign = channels * (bits / 8);
  const byteRate = sampleRate * blockAlign;
  const out = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(out);
  writeId(view, 0, 'RIFF');
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeId(view, 8, 'WAVE');
  writeId(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bits, true);
  writeId(view, 36, 'data');
  view.setUint32(40, pcm.byteLength, true);
  new Uint8Array(out, 44).set(pcm);
  return out;
}

function readExtended80(view: DataView, offset: number): number {
  const expon = view.getUint16(offset);
  const hi = view.getUint32(offset + 2);
  const lo = view.getUint32(offset + 6);
  if (expon === 0 && hi === 0 && lo === 0) return 0;
  const sign = expon & 0x8000 ? -1 : 1;
  const exp = expon & 0x7fff;
  const mantissa = hi * 2 ** 32 + lo;
  return sign * mantissa * 2 ** (exp - 16383 - 63);
}

function readId(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function writeId(view: DataView, offset: number, id: string) {
  for (let i = 0; i < 4; i++) view.setUint8(offset + i, id.charCodeAt(i));
}
