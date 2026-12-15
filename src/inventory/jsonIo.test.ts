import { describe, expect, it } from 'vitest';
import { DEFAULT_INVENTORY } from './defaults';
import {
  parseInventoryJson,
  parseLlmSettingsJson,
  parseStageFormJson,
  removeInventoryItem,
  serializeInventory,
  upsertInventoryItem,
} from './jsonIo';
import { presetForCategory } from './channelPresets';

describe('inventory jsonIo', () => {
  it('직렬화 왕복', () => {
    const text = serializeInventory(DEFAULT_INVENTORY);
    const back = parseInventoryJson(text);
    expect(back.items.length).toBe(DEFAULT_INVENTORY.items.length);
    expect(back.version).toBe(1);
  });

  it('CRUD upsert/remove', () => {
    let db = structuredClone(DEFAULT_INVENTORY);
    const item = {
      id: 'inv-test',
      name: 'Test Wash',
      category: 'Wash' as const,
      quantity: 3,
      channelCount: 7,
      channelMap: presetForCategory('Wash'),
      preferredZones: ['Front' as const],
    };
    db = upsertInventoryItem(db, item);
    expect(db.items.some((i) => i.id === 'inv-test')).toBe(true);
    db = removeInventoryItem(db, 'inv-test');
    expect(db.items.some((i) => i.id === 'inv-test')).toBe(false);
  });

  it('무대·LLM 설정 파싱', () => {
    const stage = parseStageFormJson(
      JSON.stringify({
        widthM: 16,
        depthM: 10,
        trussHeightM: 7,
        venue: 'outdoor',
        eventStyle: 'dance',
      }),
    );
    expect(stage.widthM).toBe(16);
    expect(stage.venue).toBe('outdoor');
    expect(stage.eventStyle).toBe('dance');

    const llm = parseLlmSettingsJson(
      JSON.stringify({
        provider: 'ollama',
        endpoint: 'http://127.0.0.1:11434',
        model: 'llama3.2',
        hasApiKey: false,
        apiKey: 'should-not-matter',
      }),
    );
    expect(llm.provider).toBe('ollama');
    expect(JSON.stringify(llm)).not.toContain('should-not-matter');
  });
});
