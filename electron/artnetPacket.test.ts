import { describe, expect, it } from 'vitest';
import {
  buildArtDmxPacket,
  buildArtSyncPacket,
  clampFps,
  parseArtDmxPacket,
} from './artnetPacket';

describe('Art-Net packets', () => {
  it('ArtDmx 헤더와 데이터를 조립한다', () => {
    const data = new Uint8Array(512);
    data[0] = 255;
    data[1] = 128;
    const packet = buildArtDmxPacket({
      sequence: 3,
      net: 0,
      subnet: 1,
      universe: 2,
      data,
    });
    expect(packet.toString('ascii', 0, 7)).toBe('Art-Net');
    expect(packet.readUInt16LE(8)).toBe(0x5000);
    expect(packet[12]).toBe(3);
    const port = packet.readUInt16LE(14);
    expect(port & 0x0f).toBe(2);
    expect((port >> 4) & 0x0f).toBe(1);
    expect(packet.readUInt16BE(16)).toBe(512);
    expect(packet[18]).toBe(255);
    expect(packet[19]).toBe(128);
  });

  it('ArtSync 패킷을 만든다', () => {
    const packet = buildArtSyncPacket();
    expect(packet.length).toBe(14);
    expect(packet.readUInt16LE(8)).toBe(0x5200);
  });

  it('FPS를 30–44로 클램프한다', () => {
    expect(clampFps(10)).toBe(30);
    expect(clampFps(40)).toBe(40);
    expect(clampFps(100)).toBe(44);
  });

  it('ArtDmx를 만들고 다시 읽는다', () => {
    const data = new Uint8Array(4);
    data[0] = 10;
    data[1] = 20;
    const packet = buildArtDmxPacket({
      sequence: 7,
      net: 0,
      subnet: 0,
      universe: 1,
      data,
    });
    const parsed = parseArtDmxPacket(packet);
    expect(parsed).not.toBeNull();
    expect(parsed!.sequence).toBe(7);
    expect(parsed!.universe).toBe(1);
    expect(parsed!.data[0]).toBe(10);
    expect(parsed!.data[1]).toBe(20);
  });

  it('잘못된 버퍼는 null', () => {
    expect(parseArtDmxPacket(Buffer.from('hello'))).toBeNull();
  });
});
