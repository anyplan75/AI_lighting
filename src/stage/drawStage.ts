/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import { worldToScreen } from './camera';
import { glowScale, strobeGate } from './glow';
import type {
  FixtureLook,
  StageCamera,
  StageFilterId,
  StageWorldRect,
} from './types';
import { matchesFilter } from './classify';

export interface DrawStageInput {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  stage: StageWorldRect;
  camera: StageCamera;
  looks: FixtureLook[];
  filter: StageFilterId;
  selectedIds: Set<string>;
  hoverId: string | null;
  iconR: number;
  timeSec: number;
  audioLevel: number;
  widthM: number;
  depthM: number;
  marquee: { x0: number; y0: number; x1: number; y1: number } | null;
  shortage?: { x: number; y: number; category: string }[];
}

export interface ScreenFixture {
  id: string;
  x: number;
  y: number;
  r: number;
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  input: DrawStageInput,
) {
  const { stage, camera, canvasW, canvasH, widthM, depthM } = input;
  const cols = Math.max(4, Math.round(widthM));
  const rows = Math.max(3, Math.round(depthM));

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  for (let i = 0; i <= cols; i++) {
    const nx = i / cols;
    const a = worldToScreen(nx, 0, stage, camera, canvasW, canvasH);
    const b = worldToScreen(nx, 1, stage, camera, canvasW, canvasH);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    const ny = j / rows;
    const a = worldToScreen(0, ny, stage, camera, canvasW, canvasH);
    const b = worldToScreen(1, ny, stage, camera, canvasW, canvasH);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const outline = [
    worldToScreen(0, 0, stage, camera, canvasW, canvasH),
    worldToScreen(1, 0, stage, camera, canvasW, canvasH),
    worldToScreen(1, 1, stage, camera, canvasW, canvasH),
    worldToScreen(0, 1, stage, camera, canvasW, canvasH),
  ];
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.beginPath();
  ctx.moveTo(outline[0]!.x, outline[0]!.y);
  for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i]!.x, outline[i]!.y);
  ctx.closePath();
  ctx.stroke();

  const lines: { y: number; label: string }[] = [
    { y: 0.12, label: 'Back Truss' },
    { y: 0.38, label: 'Mid Truss' },
    { y: 0.64, label: 'Front Truss' },
    { y: 0.88, label: 'Floor' },
  ];
  ctx.font = '10px "IBM Plex Sans", sans-serif';
  ctx.textAlign = 'left';
  for (const line of lines) {
    const a = worldToScreen(0.02, line.y, stage, camera, canvasW, canvasH);
    const b = worldToScreen(0.98, line.y, stage, camera, canvasW, canvasH);
    ctx.strokeStyle =
      line.label === 'Floor'
        ? 'rgba(232, 163, 23, 0.35)'
        : 'rgba(125, 211, 252, 0.28)';
    ctx.setLineDash(line.label === 'Floor' ? [2, 4] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(186, 198, 214, 0.7)';
    ctx.fillText(line.label, a.x + 4, a.y - 4);
  }
  ctx.restore();
}

function beamLength(look: FixtureLook, iconR: number): number {
  const tilt = look.hasPanTilt ? look.tilt / 255 : 0.55;
  return iconR * (3.2 + tilt * 5.4);
}

export interface StageClipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 빛줄기 끝이 무대 사각형 밖으로 나가지 않게 길이를 줄인다. */
export function clampRayLength(
  x: number,
  y: number,
  angle: number,
  len: number,
  bounds: StageClipRect,
  margin = 4,
): number {
  const left = bounds.x + margin;
  const top = bounds.y + margin;
  const right = bounds.x + bounds.w - margin;
  const bottom = bounds.y + bounds.h - margin;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let maxLen = len;
  if (dx > 0.001) maxLen = Math.min(maxLen, (right - x) / dx);
  if (dx < -0.001) maxLen = Math.min(maxLen, (left - x) / dx);
  if (dy > 0.001) maxLen = Math.min(maxLen, (bottom - y) / dy);
  if (dy < -0.001) maxLen = Math.min(maxLen, (top - y) / dy);
  return Math.max(0, Math.min(len, maxLen));
}

function beamHalfWidth(look: FixtureLook, length: number): number {
  const zoom = look.kind === 'moving' ? 0.08 + look.zoom * 0.42 : 0.28;
  return Math.max(4, length * zoom);
}

function drawMovingBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  look: FixtureLook,
  iconR: number,
  bright: number,
  glow: number,
  bounds: StageClipRect,
) {
  if (bright <= 0.02) return;
  const angle = ((look.beamAngleDeg - 90) * Math.PI) / 180;
  const len = clampRayLength(x, y, angle, beamLength(look, iconR), bounds);
  const half = beamHalfWidth(look, len);
  const tipX = x + Math.cos(angle) * len;
  const tipY = y + Math.sin(angle) * len;
  const grad = ctx.createLinearGradient(x, y, tipX, tipY);
  grad.addColorStop(0, rgba(look.r, look.g, look.b, 0.78 * bright * glow));
  grad.addColorStop(1, rgba(look.r, look.g, look.b, 0));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(
    tipX + Math.cos(angle + Math.PI / 2) * half,
    tipY + Math.sin(angle + Math.PI / 2) * half,
  );
  ctx.lineTo(
    tipX + Math.cos(angle - Math.PI / 2) * half,
    tipY + Math.sin(angle - Math.PI / 2) * half,
  );
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  if (look.gobo) {
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(angle);
    ctx.strokeStyle = rgba(255, 255, 255, 0.45 * bright);
    ctx.lineWidth = 1;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(0, i * 3, 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (look.prism) {
    ctx.save();
    ctx.translate(x + Math.cos(angle) * iconR * 1.6, y + Math.sin(angle) * iconR * 1.6);
    ctx.strokeStyle = rgba(look.r, look.g, look.b, 0.7 * bright);
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(4, 3);
    ctx.lineTo(-4, 3);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

function drawWashGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  look: FixtureLook,
  iconR: number,
  bright: number,
  glow: number,
) {
  if (bright <= 0.02) return;
  const rad = iconR * (1.8 + look.zoom * 1.4);
  const g = ctx.createRadialGradient(x, y, iconR * 0.2, x, y, rad);
  g.addColorStop(0, rgba(look.r, look.g, look.b, 0.85 * bright * glow));
  g.addColorStop(1, rgba(look.r, look.g, look.b, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fill();
}

function drawHousing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  look: FixtureLook,
  iconR: number,
  selected: boolean,
  hovered: boolean,
) {
  const outline = selected
    ? '#f8fafc'
    : hovered
      ? '#e8a317'
      : 'rgba(226,232,240,0.85)';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(((look.rotationDeg - 90) * Math.PI) / 180);

  if (look.kind === 'moving') {
    ctx.fillStyle = '#1b2330';
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    roundRect(ctx, -iconR * 0.7, -iconR * 0.95, iconR * 1.4, iconR * 1.9, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(look.r, look.g, look.b, 0.25 + look.dimmer * 0.75);
    ctx.beginPath();
    ctx.arc(0, iconR * 0.35, iconR * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
  } else if (look.kind === 'bar') {
    const len = Math.max(iconR * 2.4, iconR * (1.8 + look.pixelCount * 0.36));
    const h = Math.max(8, iconR * 0.72);
    ctx.fillStyle = '#151b24';
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    roundRect(ctx, -len / 2, -h / 2, len, h, 2);
    ctx.fill();
    ctx.stroke();
    const n = look.pixels.length;
    const cellW = (len - 4) / n;
    look.pixels.forEach((px, i) => {
      const b = px.brightness;
      ctx.fillStyle =
        b <= 0.02
          ? 'rgba(71,85,105,0.7)'
          : rgba(px.r, px.g, px.b, 0.25 + b * 0.75);
      ctx.fillRect(-len / 2 + 2 + i * cellW, -h / 2 + 2, Math.max(1, cellW - 1), h - 4);
    });
  } else if (look.kind === 'blinder') {
    const cols = look.lampCount === 8 ? 4 : look.lampCount === 4 ? 2 : 2;
    const rows = look.lampCount === 8 ? 2 : look.lampCount === 4 ? 2 : 1;
    const cell = iconR * 0.7;
    const w = cols * cell;
    const h = rows * cell;
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lx = -w / 2 + cell * (c + 0.5);
        const ly = -h / 2 + cell * (r + 0.5);
        const amber = look.a > look.w;
        ctx.beginPath();
        ctx.arc(lx, ly, cell * 0.32, 0, Math.PI * 2);
        ctx.fillStyle =
          look.dimmer <= 0.02
            ? 'rgba(120, 90, 40, 0.45)'
            : amber
              ? rgba(255, 170, 40, 0.35 + look.dimmer * 0.65)
              : rgba(255, 214, 140, 0.35 + look.dimmer * 0.65);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 236, 179, 0.7)';
        ctx.stroke();
      }
    }
  } else if (look.kind === 'strobe') {
    ctx.fillStyle = '#1a2230';
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    roundRect(ctx, -iconR * 0.95, -iconR * 0.45, iconR * 1.9, iconR * 0.9, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(look.r || 220, look.g || 230, look.b || 255, 0.2 + look.dimmer * 0.8);
    ctx.fillRect(-iconR * 0.7, -iconR * 0.18, iconR * 1.4, iconR * 0.36);
  } else if (look.kind === 'laser') {
    ctx.beginPath();
    ctx.moveTo(0, -iconR * 0.7);
    ctx.lineTo(iconR * 0.7, iconR * 0.55);
    ctx.lineTo(-iconR * 0.7, iconR * 0.55);
    ctx.closePath();
    ctx.fillStyle = '#142018';
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.stroke();
  } else if (look.kind === 'fog') {
    ctx.fillStyle = 'rgba(148,163,184,0.18)';
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, iconR * 1.1, iconR * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, iconR * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = '#15202b';
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, iconR * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = rgba(look.r, look.g, look.b, 0.2 + look.dimmer * 0.8);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, iconR * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * look.dimmer);
    ctx.strokeStyle = rgba(look.r, look.g, look.b, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, iconR * 0.86, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLaserFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  look: FixtureLook,
  iconR: number,
  bright: number,
  glow: number,
  bounds: StageClipRect,
) {
  if (bright <= 0.02) return;
  const base = ((look.beamAngleDeg - 90) * Math.PI) / 180;
  const spread = 0.35 + look.zoom * 0.7;
  const len = iconR * 8;
  ctx.save();
  ctx.strokeStyle = rgba(look.r || 40, look.g || 255, look.b || 90, 0.55 * bright * glow);
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const t = -spread + (spread * 2 * i) / 6;
    const angle = base + t;
    const ray = clampRayLength(x, y, angle, len, bounds);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * ray, y + Math.sin(angle) * ray);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  iconR: number,
  bright: number,
  timeSec: number,
  audioLevel: number,
) {
  const puff = 0.35 + bright * 0.65 + audioLevel * 0.15;
  for (let i = 0; i < 4; i++) {
    const ox = Math.sin(timeSec * 0.7 + i) * iconR * 0.8;
    const oy = Math.cos(timeSec * 0.5 + i * 1.3) * iconR * 0.4;
    const rad = iconR * (1.4 + i * 0.35) * puff;
    const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, rad);
    g.addColorStop(0, `rgba(226,232,240,${0.18 * puff})`);
    g.addColorStop(1, 'rgba(226,232,240,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBarGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  look: FixtureLook,
  iconR: number,
  glow: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(((look.rotationDeg - 90) * Math.PI) / 180);
  const len = iconR * (1.6 + look.pixelCount * 0.28);
  const n = look.pixels.length;
  const cellW = len / n;
  look.pixels.forEach((px, i) => {
    if (px.brightness <= 0.03) return;
    const cx = -len / 2 + cellW * (i + 0.5);
    const g = ctx.createRadialGradient(cx, 0, 1, cx, 0, iconR * 1.6);
    g.addColorStop(0, rgba(px.r, px.g, px.b, 0.45 * px.brightness * glow));
    g.addColorStop(1, rgba(px.r, px.g, px.b, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 0, iconR * 1.6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** 무대 한 프레임. 반환값은 히트테스트용 화면 좌표 */
export function drawStage(input: DrawStageInput): ScreenFixture[] {
  const { ctx, canvasW, canvasH, looks, filter, camera, stage } = input;
  ctx.clearRect(0, 0, canvasW, canvasH);
  const bg = ctx.createLinearGradient(0, 0, 0, canvasH);
  bg.addColorStop(0, '#10161e');
  bg.addColorStop(1, '#07090c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  drawGrid(ctx, input);

  if (input.shortage) {
    for (const p of input.shortage) {
      const s = worldToScreen(p.x, p.y, stage, camera, canvasW, canvasH);
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.arc(s.x, s.y, input.iconR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  const visible = looks.filter((lk) => matchesFilter(lk.kind, filter));
  const lit = visible.filter((lk) => lk.dimmer > 0.04).length;
  const glow = glowScale(lit);
  const screens: ScreenFixture[] = [];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // 빛·레이저는 무대 사각형 안에서만 그린다. 캔버스 여백으로 새지 않게 자른다.
  ctx.beginPath();
  ctx.rect(stage.x, stage.y, stage.w, stage.h);
  ctx.clip();
  for (const look of visible) {
    const p = worldToScreen(look.x, look.y, stage, camera, canvasW, canvasH);
    const gate =
      look.kind === 'strobe' || look.strobe > 0.04
        ? strobeGate(look.strobe, input.timeSec)
        : 1;
    const bright = look.dimmer * gate;
    if (look.kind === 'moving') {
      drawMovingBeam(ctx, p.x, p.y, look, input.iconR, bright, glow, stage);
    } else if (look.kind === 'wash' || look.kind === 'generic' || look.kind === 'strobe') {
      drawWashGlow(ctx, p.x, p.y, look, input.iconR, bright, glow);
    } else if (look.kind === 'bar') {
      drawBarGlow(ctx, p.x, p.y, look, input.iconR, glow);
    } else if (look.kind === 'blinder') {
      drawWashGlow(ctx, p.x, p.y, { ...look, r: 255, g: 190, b: 90 }, input.iconR, bright, glow);
    } else if (look.kind === 'laser') {
      drawLaserFan(ctx, p.x, p.y, look, input.iconR, bright, glow, stage);
    } else if (look.kind === 'fog') {
      drawFog(ctx, p.x, p.y, input.iconR, bright, input.timeSec, input.audioLevel);
    }
  }
  ctx.restore();

  for (const look of visible) {
    const p = worldToScreen(look.x, look.y, stage, camera, canvasW, canvasH);
    const hitR =
      look.kind === 'bar'
        ? input.iconR * (1.1 + look.pixelCount * 0.12)
        : input.iconR * 1.15;
    screens.push({ id: look.fixtureId, x: p.x, y: p.y, r: hitR });
    drawHousing(
      ctx,
      p.x,
      p.y,
      look,
      input.iconR,
      input.selectedIds.has(look.fixtureId),
      input.hoverId === look.fixtureId,
    );
    if (input.selectedIds.has(look.fixtureId)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, hitR + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  if (input.marquee) {
    const { x0, y0, x1, y1 } = input.marquee;
    ctx.strokeStyle = 'rgba(248,250,252,0.85)';
    ctx.fillStyle = 'rgba(232,163,23,0.12)';
    ctx.lineWidth = 1;
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }

  return screens;
}

export function tooltipLines(look: FixtureLook): string[] {
  const dim = Math.round(look.dimmer * 100);
  const hex = `#${[look.r, look.g, look.b]
    .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
    .join('')}`;
  const angle = Math.round(look.beamAngleDeg);
  return [
    look.name,
    `${look.typeLabel} · U${look.universe} @ ${look.address}`,
    `디머 ${dim}% · ${hex} · ${angle}°`,
  ];
}
