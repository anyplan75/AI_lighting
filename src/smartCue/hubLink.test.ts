/** 스마트 큐 허브 연결: 등록, 시계 맞추기, 답장, 다시 연결을 봅니다. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HubLink, hubUrl } from './hubLink';

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  close() {
    this.readyState = 3;
  }
  hear(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  types() {
    return this.sent.map((message) => message.type);
  }
}

describe('허브 주소', () => {
  it('포트를 비우면 8080이고, 틀린 주소는 null', () => {
    expect(hubUrl('192.168.0.10')).toBe('ws://192.168.0.10:8080/ws');
    expect(hubUrl(' cue.local:9001 ')).toBe('ws://cue.local:9001/ws');
    for (const wrong of ['', 'http://a', 'a b', 'a:0', 'a:70000', '999.1.1.1']) {
      expect(hubUrl(wrong)).toBeNull();
    }
  });
});

describe('허브 연결', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
    });
    // 가짜 시계에는 timeOrigin이 없습니다
    Object.defineProperty(performance, 'timeOrigin', { value: 0, configurable: true });
    FakeSocket.all = [];
    vi.stubGlobal('WebSocket', FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('조명으로 등록하고 허브 시각을 맞춘다', () => {
    const link = new HubLink('127.0.0.1');
    link.open();
    const socket = FakeSocket.all[0]!;
    socket.onopen!();
    expect(link.connected).toBe(true);
    expect(socket.sent[0]).toMatchObject({ type: 'REGISTER', part: 'LIGHTING' });
    const { clientTimeMs } = socket.sent[1] as { clientTimeMs: number };
    socket.hear({ type: 'TIME_SYNC_RES', clientTimeMs, hubTimeMs: clientTimeMs + 5000 });
    expect(link.hubNow() - clientTimeMs).toBeCloseTo(5000.5, 1);
    link.close();
  });

  it('조명에게 온 GO와 PANIC에만 답한다', () => {
    const link = new HubLink('127.0.0.1');
    link.open();
    const socket = FakeSocket.all[0]!;
    socket.onopen!();
    socket.sent = [];
    socket.hear({ type: 'GO', msgId: 'g1', cue: { id: 'c1', part: 'LIGHTING' } });
    socket.hear({ type: 'GO', msgId: 'g2', cue: { id: 'c2', part: 'AUDIO' } });
    socket.hear({ type: 'PANIC', msgId: 'p1' });
    socket.onmessage!({ data: '깨진 글자' });
    expect(socket.sent.map(({ type, refMsgId }) => [type, refMsgId])).toEqual([
      ['ACK', 'g1'],
      ['ACK', 'p1'],
    ]);
    link.close();
  });

  it('끊기거나 6초 넘게 조용하면 다시 연결하고, 닫으면 그만둔다', () => {
    const link = new HubLink('127.0.0.1');
    link.open();
    FakeSocket.all[0]!.onopen!();
    FakeSocket.all[0]!.onclose!();
    expect(link.connected).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1]!.onopen!();
    vi.advanceTimersByTime(9000);
    expect(FakeSocket.all).toHaveLength(3);
    link.close();
    vi.advanceTimersByTime(20_000);
    expect(FakeSocket.all).toHaveLength(3);
  });
});
