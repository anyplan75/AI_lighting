import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INVENTORY,
  DEFAULT_LLM_SETTINGS,
  DEFAULT_STAGE_FORM,
} from '../../src/inventory/defaults';
import { recommendPlacement } from './recommend';

describe('recommendPlacement', () => {
  it('provider none이면 규칙 폴백', async () => {
    const rec = await recommendPlacement({
      inventory: DEFAULT_INVENTORY,
      stage: DEFAULT_STAGE_FORM,
      settings: { ...DEFAULT_LLM_SETTINGS, provider: 'none' },
    });
    expect(rec.source).toBe('rules');
    expect(rec.placements.some((p) => p.fromInventory)).toBe(true);
  });

  it('LLM 연결 실패 시 규칙으로 폴백한다', async () => {
    const rec = await recommendPlacement({
      inventory: DEFAULT_INVENTORY,
      stage: DEFAULT_STAGE_FORM,
      settings: {
        provider: 'ollama',
        endpoint: 'http://127.0.0.1:9',
        model: 'nope',
        hasApiKey: false,
      },
      timeoutMs: 400,
    });
    expect(rec.source).toBe('rules');
    expect(rec.notes).toMatch(/규칙 폴백/);
  });
});
