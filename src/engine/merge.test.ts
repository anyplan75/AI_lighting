import { describe, expect, it } from 'vitest';
import { mergeLayers, mergeSameLayer } from './merge';
import { applyMasterDimmer } from './masterDimmer';
import { computeOutput } from './store';
import type { ChannelValue } from './types';

const dim = (
  fixtureId: string,
  value: number,
  changedAt = 1,
): ChannelValue => ({
  fixtureId,
  channel: 0,
  kind: 'dimmer',
  value,
  changedAt,
});

const pan = (
  fixtureId: string,
  value: number,
  changedAt = 1,
): ChannelValue => ({
  fixtureId,
  channel: 1,
  kind: 'pan',
  value,
  changedAt,
});

const color = (
  fixtureId: string,
  channel: number,
  value: number,
  changedAt = 1,
): ChannelValue => ({
  fixtureId,
  channel,
  kind: 'color',
  value,
  changedAt,
});

const vdim = (
  fixtureId: string,
  value: number,
  changedAt = 1,
): ChannelValue => ({
  fixtureId,
  channel: 0,
  kind: 'virtualDimmer',
  value,
  changedAt,
});

const control = (
  fixtureId: string,
  value: number,
  changedAt = 1,
): ChannelValue => ({
  fixtureId,
  channel: 4,
  kind: 'control',
  value,
  changedAt,
});

describe('mergeSameLayer HTP/LTP', () => {
  it('Dimmer는 HTP로 높은 값을 고른다', () => {
    const result = mergeSameLayer(dim('a', 100), dim('a', 200));
    expect(result.value).toBe(200);
  });

  it('Pan은 LTP로 최신 타임스탬프를 고른다', () => {
    const result = mergeSameLayer(pan('a', 10, 5), pan('a', 90, 50));
    expect(result.value).toBe(90);
  });

  it('Color는 LTP다', () => {
    const result = mergeSameLayer(color('a', 1, 10, 100), color('a', 1, 200, 20));
    expect(result.value).toBe(10);
  });
});

describe('레이어 우선순위', () => {
  it('Blackout이 모든 채널을 0으로 만든다', () => {
    const out = mergeLayers([
      {
        layer: 'blackout',
        active: true,
        values: [dim('a', 0), pan('a', 0), color('a', 2, 0)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 255), pan('a', 128), color('a', 2, 200)],
      },
    ]);
    expect(out.every((v) => v.value === 0)).toBe(true);
  });

  it('Safe Look이 Override·모드보다 우선한다', () => {
    const out = mergeLayers([
      {
        layer: 'safeLook',
        active: true,
        values: [dim('a', 180)],
      },
      {
        layer: 'override',
        active: true,
        values: [dim('a', 255)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 50)],
      },
    ]);
    expect(out.find((v) => v.fixtureId === 'a')?.value).toBe(180);
  });

  it('Override가 모드보다 우선한다', () => {
    const out = mergeLayers([
      {
        layer: 'override',
        active: true,
        values: [dim('a', 200)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 50)],
      },
    ]);
    expect(out.find((v) => v.fixtureId === 'a')?.value).toBe(200);
  });

  it('Hold가 Override보다 우선한다', () => {
    const out = mergeLayers([
      {
        layer: 'hold',
        active: true,
        values: [dim('a', 77)],
      },
      {
        layer: 'override',
        active: true,
        values: [dim('a', 255)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 10)],
      },
    ]);
    expect(out.find((v) => v.fixtureId === 'a')?.value).toBe(77);
  });

  it('external(Art-Net 따라가기)은 Mode보다 위·Override보다 아래', () => {
    const beatMode = mergeLayers([
      {
        layer: 'external',
        active: true,
        values: [dim('a', 220), pan('a', 40)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 10), pan('a', 200)],
      },
    ]);
    expect(beatMode.find((v) => v.kind === 'dimmer')?.value).toBe(220);
    expect(beatMode.find((v) => v.kind === 'pan')?.value).toBe(40);

    const loseToOverride = mergeLayers([
      {
        layer: 'override',
        active: true,
        values: [dim('a', 50)],
      },
      {
        layer: 'external',
        active: true,
        values: [dim('a', 255)],
      },
      {
        layer: 'mode',
        active: true,
        values: [dim('a', 10)],
      },
    ]);
    expect(loseToOverride.find((v) => v.kind === 'dimmer')?.value).toBe(50);
  });

  it('Blackout은 external보다도 우선한다', () => {
    const out = mergeLayers([
      {
        layer: 'blackout',
        active: true,
        values: [dim('a', 0)],
      },
      {
        layer: 'external',
        active: true,
        values: [dim('a', 255)],
      },
    ]);
    expect(out.find((v) => v.kind === 'dimmer')?.value).toBe(0);
  });
});

describe('마스터 디머', () => {
  it('Dimmer와 가상 디머에만 곱한다', () => {
    const values: ChannelValue[] = [
      dim('a', 200),
      vdim('b', 100),
      pan('a', 128),
      control('a', 50),
      color('a', 1, 255),
    ];
    const out = applyMasterDimmer(values, 0.5);
    expect(out.find((v) => v.kind === 'dimmer')?.value).toBe(100);
    expect(out.find((v) => v.kind === 'virtualDimmer')?.value).toBe(50);
    expect(out.find((v) => v.kind === 'pan')?.value).toBe(128);
    expect(out.find((v) => v.kind === 'control')?.value).toBe(50);
    expect(out.find((v) => v.kind === 'color')?.value).toBe(255);
  });
});

describe('computeOutput 통합', () => {
  it('기본 모드는 타임라인 더미를 출력한다', () => {
    const out = computeOutput({
      blackout: false,
      safeLook: false,
      hold: false,
      heldValues: null,
      activeOverrideId: null,
      activeMode: 'timeline',
      masterDimmer: 1,
    });
    expect(out.length).toBeGreaterThan(0);
    const washDim = out.find(
      (v) => v.fixtureId === 'fx-wash-1' && v.kind === 'dimmer',
    );
    expect(washDim?.value).toBe(200);
  });

  it('Blackout > Safe Look', () => {
    const out = computeOutput({
      blackout: true,
      safeLook: true,
      hold: false,
      heldValues: null,
      activeOverrideId: null,
      activeMode: 'timeline',
      masterDimmer: 1,
    });
    expect(out.every((v) => v.value === 0)).toBe(true);
  });
});
