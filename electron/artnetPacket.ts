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
