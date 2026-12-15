#!/usr/bin/env node
/**
 * 배포 산출물 문자열 누출 스캔.
 * - 렌더러(dist/): 프롬프트·규칙 폴백·키 IPC 등 금지
 * - main(dist-electron/): 평문 키 패턴·load-api-key IPC·소스맵만 금지 (프롬프트는 main 허용)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 어디에도 있으면 안 됨 (키 유출·구 IPC) */
const EVERYWHERE_FORBIDDEN = [
  { name: 'openai-sk-prefix', re: /\bsk-[A-Za-z0-9]{20,}/ },
  { name: 'load-api-key-ipc', re: /ai:load-api-key/ },
  { name: 'loadLlmApiKey', re: /loadLlmApiKey/ },
];

/** 렌더러 번들에만 금지 (main에는 AI IP가 있어도 됨) */
const RENDERER_FORBIDDEN = [
  { name: 'ai-system-prompt', re: /You are a stage lighting designer/i },
  { name: 'bearer-literal', re: /Authorization['"`]\s*:\s*['"`]Bearer / },
  { name: 'rule-fallback-note', re: /규칙 기반 배치 추천/ },
  { name: 'buildDesiredSlots', re: /buildDesiredSlots/ },
  { name: 'recommendWithRules', re: /recommendWithRules/ },
  { name: 'callLlmForPlacement', re: /callLlmForPlacement/ },
];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, files);
    else if (/\.(js|mjs|cjs|css|html|map)$/i.test(name)) files.push(p);
  }
  return files;
}

function isRendererBundle(file) {
  const rel = path.relative(ROOT, file);
  return rel.startsWith(`dist${path.sep}`) && !rel.startsWith(`dist-electron${path.sep}`);
}

const hits = [];
const distExists = fs.existsSync(path.join(ROOT, 'dist'));
const electronExists = fs.existsSync(path.join(ROOT, 'dist-electron'));

if (!distExists && !electronExists) {
  console.error('scan:leak — dist/ 또는 dist-electron/ 없음. 먼저 npm run build');
  process.exit(2);
}

for (const rel of ['dist', 'dist-electron']) {
  const dir = path.join(ROOT, rel);
  for (const file of walk(dir)) {
    if (file.endsWith('.map')) {
      hits.push({ file, name: 'sourcemap-file', detail: '.map present' });
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    for (const rule of EVERYWHERE_FORBIDDEN) {
      if (rule.re.test(text)) {
        hits.push({ file, name: rule.name, detail: 'matched' });
      }
    }
    if (isRendererBundle(file)) {
      for (const rule of RENDERER_FORBIDDEN) {
        if (rule.re.test(text)) {
          hits.push({ file, name: rule.name, detail: 'in renderer bundle' });
        }
      }
    }
  }
}

if (hits.length) {
  console.error('scan:leak FAIL');
  for (const h of hits) {
    console.error(`  [${h.name}] ${path.relative(ROOT, h.file)} — ${h.detail}`);
  }
  process.exit(1);
}

console.log('scan:leak OK — 렌더러 민감 문자열·소스맵·구 IPC 없음');
