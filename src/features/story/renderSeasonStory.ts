/**
 * Draws the season story card (PRD 4.1) on a 1080×1920 canvas, on the device, from a
 * SeasonStoryModel only (shared/engine/seasonStory.ts): nothing private can reach the picture
 * because nothing private is in the model. Colours and the font come from the live design tokens
 * (CSS custom properties), and the scene is the product's own landscape (ADR-039 §8): the
 * SeasonTrail SVG is mounted off screen, its token colours are resolved, and it is drawn as an image.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { SeasonStoryModel } from '../../../shared/engine/seasonStory';
import type { SeasonDayState } from '../../../shared/engine/seasonDays';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { SeasonTrail } from '../../shared/components/scene/SeasonTrail';

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const SCENE_RATIO = 128 / 260;
const MARGIN = 100;

type Palette = Record<
  'page' | 'nested' | 'text' | 'subtle' | 'subtlest' | 'success' | 'reward' | 'borderBold',
  string
>;

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    page: v('--surface-page'),
    nested: v('--surface-nested'),
    text: v('--text-default'),
    subtle: v('--text-subtle'),
    subtlest: v('--text-subtlest'),
    success: v('--bg-success-bold'),
    reward: v('--bg-reward-bold'),
    borderBold: v('--border-bold'),
  };
}

function fontFamily(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'Vazirmatn, Tahoma, sans-serif';
}

/** The scene as an image: mount, resolve token colours to literal values, serialise. */
async function sceneImage(model: SeasonStoryModel, width: number): Promise<HTMLImageElement> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;inset-inline-start:-10000px;top:0;width:${width}px;pointer-events:none;`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(
        React.createElement(SeasonTrail, {
          days: model.days.map((state) => ({ state, isToday: false })),
          moment: model.ended ? 'dusk' : 'season',
          surface: 'page',
          fadeStart: false,
          fit: 'band',
        })
      );
    });
    const svg = host.querySelector('svg');
    if (!svg) throw new Error('scene not mounted');
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const live = Array.from(svg.querySelectorAll('*'));
    const copies = Array.from(clone.querySelectorAll('*'));
    live.forEach((el, i) => {
      const cs = getComputedStyle(el);
      const out = copies[i];
      for (const attr of ['fill', 'stroke'] as const) {
        const raw = out.getAttribute(attr);
        if (raw && !raw.startsWith('url(') && raw !== 'none') out.setAttribute(attr, cs.getPropertyValue(attr));
      }
      if (el.tagName.toLowerCase() === 'stop') out.setAttribute('stop-color', cs.getPropertyValue('stop-color'));
      out.removeAttribute('class');
    });
    const height = Math.round(width * SCENE_RATIO);
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('scene image failed'));
      img.src = url;
    });
    return img;
  } finally {
    root.unmount();
    host.remove();
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
}

export function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  // Safari before 16, Chrome before 99 and Firefox before 112 have no roundRect.
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function dot(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawDay(ctx: CanvasRenderingContext2D, p: Palette, state: SeasonDayState, x: number, y: number, s: number) {
  const r = Math.round(s * 0.2);
  const line = Math.max(3, Math.round(s * 0.06));
  if (state === 'standard' || state === 'mastery') {
    ctx.fillStyle = p.success;
    roundedRect(ctx, x, y, s, s, r);
    ctx.fill();
    if (state === 'mastery') {
      // Amber on green is almost one lightness; the page-coloured ring keeps the dot readable
      // when the card is seen small, and for colour-blind viewers.
      dot(ctx, p.page, x + s / 2, y + s / 2, s * 0.36);
      dot(ctx, p.reward, x + s / 2, y + s / 2, s * 0.24);
    }
    return;
  }
  if (state === 'future') {
    ctx.fillStyle = p.nested;
    roundedRect(ctx, x, y, s, s, r);
    ctx.fill();
    return;
  }
  ctx.lineWidth = line;
  // One step stronger than the in-app map: a shared picture is seen small and without a legend.
  ctx.strokeStyle = state === 'unlogged' ? p.borderBold : p.subtlest;
  ctx.setLineDash(state === 'unlogged' ? [line * 2, line * 2] : []);
  roundedRect(ctx, x + line / 2, y + line / 2, s - line, s - line, r);
  ctx.stroke();
  ctx.setLineDash([]);
  if (state === 'reviewed') {
    dot(ctx, p.subtle, x + s / 2, y + s / 2, s * 0.24);
  }
}

/** Renders the card and returns it as a PNG blob. */
export async function renderSeasonStory(model: SeasonStoryModel): Promise<Blob> {
  const p = readPalette();
  const family = fontFamily();
  await Promise.all(
    ['400', '600', '700'].map((w) => document.fonts?.load(`${w} 48px ${family}`).catch(() => undefined))
  );

  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.direction = 'rtl';
  ctx.textBaseline = 'alphabetic';
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  const cx = STORY_WIDTH / 2;
  const right = STORY_WIDTH - MARGIN;

  ctx.fillStyle = p.page;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // Header: the product name at the start (right), the card's dates at the end.
  ctx.textAlign = 'right';
  ctx.fillStyle = p.text;
  ctx.font = font(700, 44);
  ctx.fillText('بوشیدو', right, 168);
  ctx.textAlign = 'left';
  ctx.fillStyle = p.subtle;
  ctx.font = font(400, 34);
  ctx.fillText(model.rangeFa, MARGIN, 168);

  // The scene: the season's trail (dusk once the season ended).
  const scene = await sceneImage(model, STORY_WIDTH);
  ctx.drawImage(scene, 0, 220, STORY_WIDTH, Math.round(STORY_WIDTH * SCENE_RATIO));

  // The rate, as on «مسیر».
  ctx.textAlign = 'center';
  ctx.fillStyle = p.subtle;
  ctx.font = font(600, 44);
  ctx.fillText(model.title, cx, 840);
  ctx.fillStyle = p.text;
  ctx.font = font(700, 200);
  ctx.fillText(model.adherencePercent == null ? '—' : `${toPersianDigits(model.adherencePercent)}٪`, cx, 1050);
  ctx.fillStyle = p.subtle;
  ctx.font = font(400, 44);
  ctx.fillText(model.rateLabelFa, cx, 1120);

  // The season's meaning, in the user's words.
  let y = 1230;
  if (model.meaning) {
    ctx.fillStyle = p.text;
    ctx.font = font(600, 52);
    for (const line of wrapLines(ctx, `«${model.meaning}»`, STORY_WIDTH - MARGIN * 2, 2)) {
      ctx.fillText(line, cx, y);
      y += 76;
    }
  }

  // Counts: standard days, and «روز پیشرو» as their subset.
  y = Math.max(y + 80, 1390);
  const col = (STORY_WIDTH - MARGIN * 2) / 2;
  const counts: Array<[number, string, string]> = [
    [model.standardDays, 'روز استاندارد', p.success],
    [model.masteryDays, 'روز پیشرو', p.reward],
  ];
  counts.forEach(([value, label, color], i) => {
    const mid = right - col * i - col / 2;
    ctx.fillStyle = p.text;
    ctx.font = font(700, 88);
    ctx.fillText(toPersianDigits(value), mid, y);
    ctx.font = font(400, 36);
    const w = ctx.measureText(label).width;
    ctx.fillStyle = p.subtle;
    ctx.fillText(label, mid - 14, y + 60);
    dot(ctx, color, mid + w / 2 + 6, y + 47, 10);
  });

  // The days of the season, first day at the top start (right), like the «مسیر» map. The grid
  // fits the room left above the footer, so a 90-day season never runs into it.
  const long = model.days.length > 45;
  const cols = long ? 18 : 10;
  const gap = long ? 10 : 16;
  const rows = Math.max(1, Math.ceil(model.days.length / cols));
  const gridTop = y + 130;
  const room = STORY_HEIGHT - 150 - gridTop;
  const size = Math.min(
    (STORY_WIDTH - MARGIN * 2 - gap * (cols - 1)) / cols,
    (room - gap * (rows - 1)) / rows
  );
  const gridRight = cx + (cols * size + (cols - 1) * gap) / 2;
  model.days.forEach((state, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    drawDay(ctx, p, state, gridRight - size - c * (size + gap), gridTop + r * (size + gap), size);
  });

  // Footer: where the season stands.
  ctx.textAlign = 'center';
  ctx.fillStyle = p.subtlest;
  ctx.font = font(400, 32);
  ctx.fillText(model.progressFa, cx, STORY_HEIGHT - 80);

  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png failed'))), 'image/png')
  );
}
