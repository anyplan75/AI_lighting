/**
 * Art-Net 패킷 조립 (메인·테스트 공용, Node dgram 없음).
 */

const ARTNET_ID = Buffer.from('Art-Net\0', 'ascii');
const OP_DMX = 0x5000;
const OP_SYNC = 0x5200;
const PROTOCOL = 14;

/** ArtDmx: 헤더 18 + 데이터(짝수 길이, 최대 512) */
export function buildArtDmxPacket(opts: {
  sequence: number;
  physical?: number;
  net: number;
  subnet: number;
  universe: number;
  data: Uint8Array;
}): Buffer {
  const dataLen = Math.min(512, opts.data.length);
  const paddedLen = dataLen + (dataLen % 2); // Art-Net은 짝수 길이
  const packet = Buffer.alloc(18 + paddedLen);
  ARTNET_ID.copy(packet, 0);
  packet.writeUInt16LE(OP_DMX, 8);
  packet.writeUInt16BE(PROTOCOL, 10);
  packet[12] = opts.sequence & 0xff;
  packet[13] = (opts.physical ?? 0) & 0xff;
  const portAddress =
    ((opts.net & 0x7f) << 8) |
    ((opts.subnet & 0x0f) << 4) |
    (opts.universe & 0x0f);
  packet.writeUInt16LE(portAddress & 0xffff, 14);
  packet.writeUInt16BE(paddedLen, 16);
  Buffer.from(opts.data.buffer, opts.data.byteOffset, dataLen).copy(packet, 18);
  return packet;
}

export function buildArtSyncPacket(): Buffer {
  const packet = Buffer.alloc(14);
  ARTNET_ID.copy(packet, 0);
  packet.writeUInt16LE(OP_SYNC, 8);
  packet.writeUInt16BE(PROTOCOL, 10);
  packet[12] = 0;
  packet[13] = 0;
  return packet;
}

export function clampFps(fps: number): number {
  if (!Number.isFinite(fps)) return 40;
  return Math.max(30, Math.min(44, Math.round(fps)));
}

/** ArtDmx 수신 파싱 결과 (논리 매핑 전 원시 포트 주소) */
export interface ParsedArtDmx {
  sequence: number;
  physical: number;
  net: number;
  subnet: number;
  universe: number;
  /** 0–512 채널 데이터 */
  data: Uint8Array;
}

/**
 * ArtDmx UDP 페이로드를 읽는다. Art-Net이 아니거나 OpCode가 다르면 null.
 * 초보자용: MA2·노드가 보낸 512채널 한 묶음을 숫자 배열로 꺼낸다.
 */
export function parseArtDmxPacket(buf: Buffer | Uint8Array): ParsedArtDmx | null {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.length < 18) return null;
  if (b.toString('ascii', 0, 7) !== 'Art-Net') return null;
  if (b[7] !== 0) return null;
  if (b.readUInt16LE(8) !== OP_DMX) return null;
  const sequence = b[12];
  const physical = b[13];
  const port = b.readUInt16LE(14);
  const net = (port >> 8) & 0x7f;
  const subnet = (port >> 4) & 0x0f;
  const universe = port & 0x0f;
  const length = Math.min(512, b.readUInt16BE(16));
  if (b.length < 18 + length) return null;
  const data = Uint8Array.from(b.subarray(18, 18 + length));
  return { sequence, physical, net, subnet, universe, data };
}
