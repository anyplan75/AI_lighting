/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import type {
  InventoryDb,
  LlmSettings,
  PlacementRecommendation,
  StageForm,
} from '../../src/inventory/types';
import { eventStyleLabel } from './ruleFallback';

export interface LlmCallOptions {
  settings: LlmSettings;
  /** secrets 또는 환경에서 읽은 키. 없으면 Authorization 생략(Ollama) */
  apiKey?: string | null;
  inventory: InventoryDb;
  stage: StageForm;
  timeoutMs?: number;
}

function buildPrompt(inventory: InventoryDb, stage: StageForm): string {
  const items = inventory.items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    quantity: i.quantity,
    channelCount: i.channelCount,
    preferredZones: i.preferredZones,
  }));
  return [
    'You are a stage lighting designer. Reply with ONLY valid JSON (no markdown).',
    'Schema:',
    '{',
    '  "placements": [{',
    '    "inventoryItemId": string|null,',
    '    "name": string,',
    '    "category": "Beam"|"Spot"|"Wash"|"PAR"|"Bar"|"Strobe"|"Blinder",',
    '    "fromInventory": boolean,',
    '    "x": number, "y": number,',
    '    "mountZone": "Front"|"Back"|"Floor"|"Effect",',
    '    "role": "wash"|"key"|"accent"|"strobe"|"blinder"|"effect"|"floor",',
    '    "reason": string,',
    '    "universe": number,',
    '    "startChannel": number',
    '  }],',
    '  "shortage": [{ "category": string, "name": string, "quantity": number, "reason": string }],',
    '  "notes": string',
    '}',
    'Rules:',
    '- Prefer fixtures within owned inventory quantities.',
    '- Put missing needs only in shortage (and optional fromInventory:false placements).',
    '- x,y are normalized 0..1 stage coordinates.',
    '- Assign universe/startChannel without overlapping channels.',
    '',
    `Stage: ${stage.widthM}x${stage.depthM}m, truss ${stage.trussHeightM}m,`,
    `venue=${stage.venue}, event=${eventStyleLabel(stage.eventStyle)},`,
    `front=${stage.hasFront}, back=${stage.hasBack}, side=${stage.hasSide}, floor=${stage.hasFloor}`,
    `Inventory: ${JSON.stringify(items)}`,
  ].join('\n');
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('LLM 응답에서 JSON을 찾지 못했습니다');
  }
}

/**
 * OpenAI 호환(/v1/chat/completions) 또는 Ollama(/api/chat) 호출.
 * 실패 시 throw — 호출측에서 규칙 폴백.
 */
export async function callLlmForPlacement(
  opts: LlmCallOptions,
): Promise<unknown> {
  const { settings, inventory, stage } = opts;
  const timeoutMs = opts.timeoutMs ?? 25_000;
  const prompt = buildPrompt(inventory, stage);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (settings.provider === 'ollama') {
      const base = settings.endpoint.replace(/\/$/, '');
      const url = `${base}/api/chat`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.model || 'llama3.2',
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: 'Return only JSON.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Ollama HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        message?: { content?: string };
      };
      const content = data.message?.content ?? '';
      return extractJson(content);
    }

    if (settings.provider === 'openai-compatible') {
      const base = settings.endpoint.replace(/\/$/, '');
      const url = `${base}/chat/completions`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (opts.apiKey) {
        headers.Authorization = `Bearer ${opts.apiKey}`;
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.model || 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'Return only JSON.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content ?? '';
      return extractJson(content);
    }

    throw new Error('LLM provider가 none입니다');
  } finally {
    clearTimeout(timer);
  }
}

/** LLM JSON → PlacementRecommendation 초안 (채널맵은 호출측에서 채움) */
export function coerceLlmRecommendation(
  raw: unknown,
  source: PlacementRecommendation['source'],
): {
  placements: Array<Record<string, unknown>>;
  shortage: Array<Record<string, unknown>>;
  notes: string;
  source: PlacementRecommendation['source'];
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('빈 LLM 응답');
  }
  const o = raw as Record<string, unknown>;
  return {
    source,
    placements: Array.isArray(o.placements)
      ? (o.placements as Array<Record<string, unknown>>)
      : [],
    shortage: Array.isArray(o.shortage)
      ? (o.shortage as Array<Record<string, unknown>>)
      : [],
    notes: typeof o.notes === 'string' ? o.notes : 'LLM 추천',
  };
}
