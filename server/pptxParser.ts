/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

export interface ParsedSlideTextRun {
  text: string;
  color?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontFamily?: string;
}

export interface ParsedSlideTextParagraph {
  align?: 'left' | 'center' | 'right' | 'justify';
  bullet?: string;
  level?: number;
  runs: ParsedSlideTextRun[];
}

export interface ParsedSlideCanvasElement {
  id: string;
  kind: 'shape' | 'image' | 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg?: number;
  shapeType?: 'rect' | 'roundRect' | 'ellipse' | 'line' | 'textBox';
  fillColor?: string;
  fillOpacity?: number;
  gradientCss?: string;
  borderColor?: string;
  borderWidthPt?: number;
  borderRadiusPt?: number;
  paragraphs?: ParsedSlideTextParagraph[];
  verticalAlign?: 'top' | 'middle' | 'bottom';
  imageUrl?: string;
  imageAlt?: string;
  tableRows?: Array<
    Array<{
      text: string;
      fillColor?: string;
      textColor?: string;
      bold?: boolean;
      align?: 'left' | 'center' | 'right';
    }>
  >;
}

export interface ParsedSlideCanvasData {
  widthPt: number;
  heightPt: number;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundImageUrl?: string;
  renderedImageUrl?: string;
  sourceFormat?: string;
  elements: ParsedSlideCanvasElement[];
}

export interface ParsedSlideSection {
  id: string;
  heading: string;
  body: string;
  imageUrl?: string;
  imageCaption?: string;
}

export interface ParsedSlide {
  id: string;
  slideNumber: number;
  title: string;
  subtitle?: string;
  bodyText?: string;
  bulletPoints?: string[];
  sections: ParsedSlideSection[];
  imageUrl?: string;
  imageCaption?: string;
  speakerNotes?: string;
  themeColor?: string;
  canvas?: ParsedSlideCanvasData;
}

const SLIDE_PALETTE = ['#06b6d4', '#f97316', '#a855f7', '#10b981', '#ec4899', '#3b82f6'];
const EMU_PER_PT = 12700;

function escXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeXmlEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16) || 32));
}

function getAttr(tag: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = tag.match(new RegExp(`\\b${escaped}="([^"]*)"`, 'i'));
  return m ? decodeXmlEntities(m[1]) : undefined;
}

function extractParagraphsFromSlideXml(xml: string): string[] {
  const paras: string[] = [];
  const pMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/gi) || [];
  for (const pXml of pMatches) {
    const runs = Array.from(pXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)).map((m) =>
      decodeXmlEntities(m[1])
    );
    const line = runs.join('').replace(/\s+/g, ' ').trim();
    if (line.length > 0) {
      paras.push(line);
    }
  }
  return paras;
}

function guessMimeExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp'].includes(ext)) return ext;
  return '.png';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function applyColorModifiers(hex: string, colorXml: string): string {
  let [r, g, b] = hexToRgb(hex);

  const tintM = colorXml.match(/<a:tint\b[^>]*val="(\d+)"/i);
  if (tintM) {
    const f = Number(tintM[1]) / 100000;
    r = r * f + 255 * (1 - f);
    g = g * f + 255 * (1 - f);
    b = b * f + 255 * (1 - f);
  }
  const shadeM = colorXml.match(/<a:shade\b[^>]*val="(\d+)"/i);
  if (shadeM) {
    const f = Number(shadeM[1]) / 100000;
    r = r * f;
    g = g * f;
    b = b * f;
  }
  const lumModM = colorXml.match(/<a:lumMod\b[^>]*val="(\d+)"/i);
  const lumOffM = colorXml.match(/<a:lumOff\b[^>]*val="(-?\d+)"/i);
  if (lumModM || lumOffM) {
    const mod = lumModM ? Number(lumModM[1]) / 100000 : 1;
    const off = lumOffM ? (Number(lumOffM[1]) / 100000) * 255 : 0;
    r = r * mod + off;
    g = g * mod + off;
    b = b * mod + off;
  }
  return rgbToHex(r, g, b);
}

interface PptxTheme {
  colors: Record<string, string>;
  majorFont: string;
  minorFont: string;
}

function resolveColorXml(
  colorContainerXml: string,
  theme: PptxTheme
): { hex: string; opacity?: number } | null {
  if (!colorContainerXml) return null;
  if (/<a:noFill\b/i.test(colorContainerXml)) return null;

  let baseHex: string | null = null;
  let innerBlock = colorContainerXml;

  const srgbMatch = colorContainerXml.match(/<a:srgbClr\b[^>]*val="([0-9a-f]{6})"[^>]*>([\s\S]*?)<\/a:srgbClr>|<a:srgbClr\b[^>]*val="([0-9a-f]{6})"[^>]*\/>/i);
  if (srgbMatch) {
    baseHex = `#${(srgbMatch[1] || srgbMatch[3]).toLowerCase()}`;
    innerBlock = srgbMatch[2] || '';
  }

  if (!baseHex) {
    const schemeMatch = colorContainerXml.match(/<a:schemeClr\b[^>]*val="([^"]+)"[^>]*>([\s\S]*?)<\/a:schemeClr>|<a:schemeClr\b[^>]*val="([^"]+)"[^>]*\/>/i);
    if (schemeMatch) {
      const key = (schemeMatch[1] || schemeMatch[3]).toLowerCase();
      baseHex = theme.colors[key] || '#0f172a';
      innerBlock = schemeMatch[2] || '';
    }
  }

  if (!baseHex) {
    const sysMatch = colorContainerXml.match(/<a:sysClr\b[^>]*lastClr="([0-9a-f]{6})"[^>]*\/?>/i);
    if (sysMatch) {
      baseHex = `#${sysMatch[1].toLowerCase()}`;
    }
  }

  if (!baseHex) return null;
  const resolved = innerBlock ? applyColorModifiers(baseHex, innerBlock) : baseHex;
  const alphaMatch = innerBlock.match(/<a:alpha\b[^>]*val="(\d+)"/i);
  const opacity = alphaMatch ? Math.max(0.05, Math.min(1, Number(alphaMatch[1]) / 100000)) : undefined;
  return { hex: resolved, opacity };
}

function parseFillXml(
  xml: string,
  theme: PptxTheme
): { fillColor?: string; fillOpacity?: number; gradientCss?: string } {
  if (!xml || /<a:noFill\b/i.test(xml)) return {};
  const solidM = xml.match(/<a:solidFill\b[^>]*>([\s\S]*?)<\/a:solidFill>/i);
  if (solidM) {
    const c = resolveColorXml(solidM[1], theme);
    if (c) return { fillColor: c.hex, fillOpacity: c.opacity };
  }
  const gradM = xml.match(/<a:gradFill\b[^>]*>([\s\S]*?)<\/a:gradFill>/i);
  if (gradM) {
    const gsMatches = Array.from(gradM[1].matchAll(/<a:gs\b[^>]*pos="(\d+)"[^>]*>([\s\S]*?)<\/a:gs>/gi));
    if (gsMatches.length >= 2) {
      const stops = gsMatches
        .map((m) => {
          const posPct = Math.round(Number(m[1]) / 1000);
          const col = resolveColorXml(m[2], theme);
          return col ? `${col.hex} ${posPct}%` : null;
        })
        .filter(Boolean);
      if (stops.length >= 2) {
        const linM = gradM[1].match(/<a:lin\b[^>]*ang="(\d+)"/i);
        const deg = linM ? Math.round(Number(linM[1]) / 60000) + 90 : 135;
        return { gradientCss: `linear-gradient(${deg}deg, ${stops.join(', ')})` };
      }
    }
  }
  return {};
}

/**
 * Splits direct top-level child XML blocks of `<p:spTree>` cleanly in exact z-order
 * even when `<p:grpSp>` nests another `<p:grpSp>`.
 */
function extractTopLevelChildren(treeXml: string): Array<{ tagName: string; xml: string }> {
  const results: Array<{ tagName: string; xml: string }> = [];
  const targetTags = new Set(['p:sp', 'p:pic', 'p:graphicFrame', 'p:grpSp', 'p:cxnSp']);
  let pos = 0;

  while (pos < treeXml.length) {
    const lt = treeXml.indexOf('<', pos);
    if (lt === -1) break;
    if (treeXml.startsWith('</', lt) || treeXml.startsWith('<?', lt) || treeXml.startsWith('<!', lt)) {
      const gt = treeXml.indexOf('>', lt);
      pos = gt === -1 ? treeXml.length : gt + 1;
      continue;
    }

    const headerEnd = treeXml.indexOf('>', lt);
    if (headerEnd === -1) break;
    const headerContent = treeXml.slice(lt + 1, headerEnd);
    const spaceIdx = headerContent.search(/[\s/]/);
    const tagName = spaceIdx === -1 ? headerContent : headerContent.slice(0, spaceIdx);
    const isSelfClosing = headerContent.trimEnd().endsWith('/');

    if (isSelfClosing) {
      pos = headerEnd + 1;
      continue;
    }

    // Track depth to find matching closing tag </tagName>
    let depth = 1;
    let scan = headerEnd + 1;
    const openPrefix = `<${tagName}`;
    const closeTag = `</${tagName}>`;

    while (depth > 0 && scan < treeXml.length) {
      const nextOpen = treeXml.indexOf(openPrefix, scan);
      const nextClose = treeXml.indexOf(closeTag, scan);
      if (nextClose === -1) {
        scan = treeXml.length;
        break;
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const afterName = treeXml[nextOpen + openPrefix.length];
        if (afterName === '>' || /\s/.test(afterName || '') || afterName === '/') {
          const openEnd = treeXml.indexOf('>', nextOpen);
          if (openEnd !== -1 && treeXml[openEnd - 1] !== '/') {
            depth++;
          }
          scan = (openEnd === -1 ? nextOpen : openEnd) + 1;
          continue;
        }
        scan = nextOpen + openPrefix.length;
        continue;
      }
      depth--;
      scan = nextClose + closeTag.length;
    }

    if (targetTags.has(tagName)) {
      results.push({ tagName, xml: treeXml.slice(lt, scan) });
    }
    pos = scan;
  }

  return results;
}

interface XfrmBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg?: number;
}

function parseXfrmBox(xml: string): XfrmBox | null {
  const xfrmMatch = xml.match(/<(?:a|p):xfrm\b([^>]*)>([\s\S]*?)<\/(?:a|p):xfrm>/i);
  if (!xfrmMatch) return null;
  const attrs = xfrmMatch[1] || '';
  const body = xfrmMatch[2] || '';
  const offM = body.match(/<a:off\b[^>]*x="(-?\d+)"[^>]*y="(-?\d+)"/i);
  const extM = body.match(/<a:ext\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/i);
  if (!offM || !extM) return null;
  const rotRaw = getAttr(`<x ${attrs}>`, 'rot');
  const rotDeg = rotRaw ? Math.round(Number(rotRaw) / 60000) : undefined;
  return {
    x: Number(offM[1]) / EMU_PER_PT,
    y: Number(offM[2]) / EMU_PER_PT,
    w: Number(extM[1]) / EMU_PER_PT,
    h: Number(extM[2]) / EMU_PER_PT,
    ...(rotDeg ? { rotDeg } : {}),
  };
}

interface PlaceholderDefault {
  box: XfrmBox | null;
  defaultFontSizePt?: number;
  defaultAlign?: 'left' | 'center' | 'right' | 'justify';
  defaultColor?: string;
  defaultBold?: boolean;
}

function parsePlaceholderMap(xml: string, theme: PptxTheme): Map<string, PlaceholderDefault> {
  const map = new Map<string, PlaceholderDefault>();
  const spTreeMatch = xml.match(/<p:spTree\b[^>]*>([\s\S]*)<\/p:spTree>/i);
  if (!spTreeMatch) return map;
  const children = extractTopLevelChildren(spTreeMatch[1]);
  for (const child of children) {
    if (child.tagName !== 'p:sp') continue;
    const phMatch = child.xml.match(/<p:ph\b([^>]*)\/?>/i);
    if (!phMatch) continue;
    const attrs = `<ph ${phMatch[1]}>`;
    const type = (getAttr(attrs, 'type') || 'body').toLowerCase();
    const idx = getAttr(attrs, 'idx') || '';
    const box = parseXfrmBox(child.xml);
    const alignAttr = child.xml.match(/<a:pPr\b[^>]*algn="([^"]+)"/i)?.[1];
    const szAttr = child.xml.match(/<a:defRPr\b[^>]*sz="(\d+)"/i)?.[1] || child.xml.match(/<a:rPr\b[^>]*sz="(\d+)"/i)?.[1];
    const boldAttr = child.xml.match(/<a:defRPr\b[^>]*b="(1|true)"/i) || child.xml.match(/<a:rPr\b[^>]*b="(1|true)"/i);
    const fillMatch = child.xml.match(/<a:defRPr\b[^>]*>([\s\S]*?)<\/a:defRPr>/i);
    const col = fillMatch ? parseFillXml(fillMatch[1], theme).fillColor : undefined;

    const align: PlaceholderDefault['defaultAlign'] =
      alignAttr === 'ctr'
        ? 'center'
        : alignAttr === 'r'
        ? 'right'
        : alignAttr === 'just'
        ? 'justify'
        : type === 'ctrtitle' || type === 'subtitle'
        ? 'center'
        : undefined;

    const entry: PlaceholderDefault = {
      box,
      ...(szAttr ? { defaultFontSizePt: Number(szAttr) / 100 } : {}),
      ...(align ? { defaultAlign: align } : {}),
      ...(col ? { defaultColor: col } : {}),
      ...(boldAttr ? { defaultBold: true } : {}),
    };
    if (idx) map.set(`idx:${idx}`, entry);
    map.set(`type:${type}`, entry);
  }
  return map;
}

function parseFontFamily(rPrAttrs: string, rPrBody: string, theme: PptxTheme, isTitle: boolean): string {
  const latinMatch = rPrBody.match(/<a:latin\b[^>]*typeface="([^"]+)"/i);
  const raw = latinMatch?.[1] || '';
  if (!raw || raw.startsWith('+mj')) return theme.majorFont || 'system-ui, sans-serif';
  if (raw.startsWith('+mn')) return theme.minorFont || 'system-ui, sans-serif';
  if (isTitle && !raw) return theme.majorFont;
  return `${raw}, system-ui, sans-serif`;
}

function parseTextBody(
  xml: string,
  theme: PptxTheme,
  phDefault?: PlaceholderDefault,
  phType?: string,
  slideIsDarkBg = false
): {
  paragraphs: ParsedSlideTextParagraph[];
  verticalAlign: 'top' | 'middle' | 'bottom';
  plainLines: string[];
} {
  const txBodyMatch = xml.match(/<p:txBody\b[^>]*>([\s\S]*?)<\/p:txBody>/i);
  if (!txBodyMatch) {
    return { paragraphs: [], verticalAlign: 'top', plainLines: [] };
  }
  const txXml = txBodyMatch[1];
  const anchorAttr = txXml.match(/<a:bodyPr\b[^>]*anchor="([^"]+)"/i)?.[1];
  const verticalAlign: 'top' | 'middle' | 'bottom' =
    anchorAttr === 'ctr' ? 'middle' : anchorAttr === 'b' ? 'bottom' : 'top';

  const isTitleLike = phType === 'title' || phType === 'ctrtitle';
  const isSubLike = phType === 'subtitle';
  const fallbackSizePt =
    phDefault?.defaultFontSizePt ||
    (isTitleLike ? 36 : isSubLike ? 20 : 18);
  const fallbackColor =
    phDefault?.defaultColor || (slideIsDarkBg ? '#f8fafc' : '#0f172a');

  const pMatches = txXml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/gi) || [];
  const paragraphs: ParsedSlideTextParagraph[] = [];
  const plainLines: string[] = [];

  for (const pXml of pMatches) {
    const pPrMatch = pXml.match(/<a:pPr\b([^>]*)>([\s\S]*?)<\/a:pPr>|<a:pPr\b([^>]*)\/>/i);
    const pPrAttrs = pPrMatch ? `<pPr ${pPrMatch[1] || pPrMatch[3] || ''}>` : '';
    const pPrInner = pPrMatch?.[2] || '';
    const algn = pPrAttrs ? getAttr(pPrAttrs, 'algn') : undefined;
    const lvlAttr = pPrAttrs ? getAttr(pPrAttrs, 'lvl') : undefined;
    const align: ParsedSlideTextParagraph['align'] =
      algn === 'ctr'
        ? 'center'
        : algn === 'r'
        ? 'right'
        : algn === 'just'
        ? 'justify'
        : phDefault?.defaultAlign || 'left';

    const hasBuNone = /<a:buNone\b/i.test(pPrInner);
    const buCharM = pPrInner.match(/<a:buChar\b[^>]*char="([^"]+)"/i);
    const hasBuAuto = /<a:buAutoNum\b/i.test(pPrInner);
    const bullet = hasBuNone
      ? undefined
      : buCharM
      ? decodeXmlEntities(buCharM[1])
      : hasBuAuto
      ? '•'
      : undefined;

    const runs: ParsedSlideTextRun[] = [];
    const runRegex = /<a:r\b[^>]*>([\s\S]*?)<\/a:r>|<a:br\b[^>]*\/?>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = runRegex.exec(pXml)) !== null) {
      if (rm[0].toLowerCase().startsWith('<a:br')) {
        runs.push({ text: '\n', color: fallbackColor, fontSizePt: fallbackSizePt });
        continue;
      }
      const rXml = rm[1];
      const tMatches = Array.from(rXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi));
      const text = tMatches.map((m) => decodeXmlEntities(m[1])).join('');
      if (!text) continue;

      const rPrM = rXml.match(/<a:rPr\b([^>]*)>([\s\S]*?)<\/a:rPr>|<a:rPr\b([^>]*)\/>/i);
      const rPrAttrs = rPrM ? `<rPr ${rPrM[1] || rPrM[3] || ''}>` : '';
      const rPrInner = rPrM?.[2] || '';
      const szRaw = rPrAttrs ? getAttr(rPrAttrs, 'sz') : undefined;
      const bAttr = rPrAttrs ? getAttr(rPrAttrs, 'b') : undefined;
      const iAttr = rPrAttrs ? getAttr(rPrAttrs, 'i') : undefined;
      const uAttr = rPrAttrs ? getAttr(rPrAttrs, 'u') : undefined;
      const runFill = parseFillXml(rPrInner, theme);

      runs.push({
        text,
        color: runFill.fillColor || fallbackColor,
        fontSizePt: szRaw ? Math.max(8, Math.min(96, Number(szRaw) / 100)) : fallbackSizePt,
        bold: bAttr ? bAttr === '1' || bAttr === 'true' : phDefault?.defaultBold || isTitleLike,
        italic: iAttr === '1' || iAttr === 'true',
        underline: Boolean(uAttr && uAttr !== 'none'),
        fontFamily: parseFontFamily(rPrAttrs, rPrInner, theme, isTitleLike),
      });
    }

    const lineText = runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
    if (lineText) {
      plainLines.push(lineText);
      paragraphs.push({
        align,
        ...(bullet ? { bullet } : {}),
        ...(lvlAttr ? { level: Number(lvlAttr) || 0 } : {}),
        runs,
      });
    }
  }

  return { paragraphs, verticalAlign, plainLines };
}

function isDarkHex(hex?: string): boolean {
  if (!hex || !hex.startsWith('#')) return false;
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.45;
}

async function resolveRelMap(
  zip: JSZip,
  relsPath: string,
  baseDir: string
): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const file = zip.files[relsPath];
  if (!file) return map;
  const xml = await file.async('string');
  const tags = xml.match(/<Relationship\b[^>]*\/?>/gi) || [];
  for (const tag of tags) {
    const id = getAttr(tag, 'Id');
    const target = getAttr(tag, 'Target');
    const type = getAttr(tag, 'Type') || '';
    if (!id || !target) continue;
    const normalized = path.posix.normalize(path.posix.join(baseDir, target)).replace(/^\/+/, '');
    map.set(id, { target: normalized, type });
  }
  return map;
}

async function extractMediaAsset(
  zip: JSZip,
  mediaZipPath: string,
  uploadsDir: string,
  prefix: string,
  cache: Map<string, string>
): Promise<string | null> {
  if (cache.has(mediaZipPath)) return cache.get(mediaZipPath)!;
  const entry = zip.files[mediaZipPath] || zip.files[`ppt/media/${path.posix.basename(mediaZipPath)}`];
  if (!entry) return null;
  if (!/\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(mediaZipPath)) return null;
  try {
    const buf = await entry.async('nodebuffer');
    const ext = guessMimeExt(mediaZipPath);
    const outName = `${prefix}_${cache.size + 1}_${Date.now().toString(36)}${ext}`;
    fs.writeFileSync(path.join(uploadsDir, outName), buf);
    const url = `/uploads/${outName}`;
    cache.set(mediaZipPath, url);
    return url;
  } catch {
    return null;
  }
}

async function parseBackgroundFromXml(
  xml: string,
  relMap: Map<string, { target: string; type: string }>,
  zip: JSZip,
  theme: PptxTheme,
  uploadsDir: string,
  mediaCache: Map<string, string>,
  prefix: string
): Promise<{
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundImageUrl?: string;
} | null> {
  const bgMatch = xml.match(/<p:bg\b[^>]*>([\s\S]*?)<\/p:bg>/i);
  if (!bgMatch) return null;
  const bgXml = bgMatch[1];

  const blipMatch = bgXml.match(/<a:blip\b[^>]*r:embed="([^"]+)"/i);
  if (blipMatch) {
    const rel = relMap.get(blipMatch[1]);
    if (rel) {
      const url = await extractMediaAsset(zip, rel.target, uploadsDir, prefix, mediaCache);
      if (url) return { backgroundImageUrl: url };
    }
  }

  const fill = parseFillXml(bgXml, theme);
  if (fill.gradientCss) return { backgroundGradient: fill.gradientCss };
  if (fill.fillColor) return { backgroundColor: fill.fillColor };

  const bgRefM = bgXml.match(/<p:bgRef\b[^>]*idx="(\d+)"[^>]*>([\s\S]*?)<\/p:bgRef>/i);
  if (bgRefM) {
    const c = resolveColorXml(bgRefM[2], theme);
    if (c) return { backgroundColor: c.hex };
  }
  return null;
}

async function parseTreeElements(params: {
  treeXml: string;
  relMap: Map<string, { target: string; type: string }>;
  zip: JSZip;
  theme: PptxTheme;
  placeholders: Map<string, PlaceholderDefault>;
  slideIsDarkBg: boolean;
  uploadsDir: string;
  mediaCache: Map<string, string>;
  prefix: string;
  skipPlaceholders?: boolean;
  offsetX?: number;
  offsetY?: number;
  scaleX?: number;
  scaleY?: number;
}): Promise<{
  elements: ParsedSlideCanvasElement[];
  slideImages: string[];
  plainLines: string[];
}> {
  const {
    treeXml,
    relMap,
    zip,
    theme,
    placeholders,
    slideIsDarkBg,
    uploadsDir,
    mediaCache,
    prefix,
    skipPlaceholders = false,
    offsetX = 0,
    offsetY = 0,
    scaleX = 1,
    scaleY = 1,
  } = params;

  const elements: ParsedSlideCanvasElement[] = [];
  const slideImages: string[] = [];
  const plainLines: string[] = [];
  const children = extractTopLevelChildren(treeXml);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];

    if (child.tagName === 'p:grpSp') {
      const grpPr = child.xml.match(/<p:grpSpPr\b[^>]*>([\s\S]*?)<\/p:grpSpPr>/i)?.[1] || '';
      const box = parseXfrmBox(grpPr);
      const chOffM = grpPr.match(/<a:chOff\b[^>]*x="(-?\d+)"[^>]*y="(-?\d+)"/i);
      const chExtM = grpPr.match(/<a:chExt\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/i);

      let nextOffsetX = offsetX;
      let nextOffsetY = offsetY;
      let nextScaleX = scaleX;
      let nextScaleY = scaleY;

      if (box && chOffM && chExtM) {
        const chOffX = Number(chOffM[1]) / EMU_PER_PT;
        const chOffY = Number(chOffM[2]) / EMU_PER_PT;
        const chW = Math.max(1, Number(chExtM[1]) / EMU_PER_PT);
        const chH = Math.max(1, Number(chExtM[2]) / EMU_PER_PT);
        nextScaleX = scaleX * (box.w / chW);
        nextScaleY = scaleY * (box.h / chH);
        nextOffsetX = offsetX + box.x * scaleX - chOffX * nextScaleX;
        nextOffsetY = offsetY + box.y * scaleY - chOffY * nextScaleY;
      }

      const innerStart = child.xml.indexOf('</p:grpSpPr>');
      const innerXml = innerStart !== -1 ? child.xml.slice(innerStart + '</p:grpSpPr>'.length) : child.xml;
      const sub = await parseTreeElements({
        treeXml: innerXml,
        relMap,
        zip,
        theme,
        placeholders,
        slideIsDarkBg,
        uploadsDir,
        mediaCache,
        prefix: `${prefix}_g${i}`,
        skipPlaceholders,
        offsetX: nextOffsetX,
        offsetY: nextOffsetY,
        scaleX: nextScaleX,
        scaleY: nextScaleY,
      });
      elements.push(...sub.elements);
      slideImages.push(...sub.slideImages);
      plainLines.push(...sub.plainLines);
      continue;
    }

    if (child.tagName === 'p:pic') {
      const box = parseXfrmBox(child.xml);
      const blipMatch = child.xml.match(/<a:blip\b[^>]*r:embed="([^"]+)"/i);
      if (box && blipMatch) {
        const rel = relMap.get(blipMatch[1]);
        if (rel) {
          const imgUrl = await extractMediaAsset(zip, rel.target, uploadsDir, prefix, mediaCache);
          if (imgUrl) {
            slideImages.push(imgUrl);
            const descr = child.xml.match(/<p:cNvPr\b[^>]*descr="([^"]*)"/i)?.[1];
            elements.push({
              id: `${prefix}_img_${elements.length}`,
              kind: 'image',
              x: Math.round((offsetX + box.x * scaleX) * 10) / 10,
              y: Math.round((offsetY + box.y * scaleY) * 10) / 10,
              w: Math.round(box.w * scaleX * 10) / 10,
              h: Math.round(box.h * scaleY * 10) / 10,
              ...(box.rotDeg ? { rotDeg: box.rotDeg } : {}),
              imageUrl: imgUrl,
              ...(descr ? { imageAlt: decodeXmlEntities(descr) } : {}),
            });
          }
        }
      }
      continue;
    }

    if (child.tagName === 'p:graphicFrame') {
      const box = parseXfrmBox(child.xml);
      const tblMatch = child.xml.match(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/i);
      if (box && tblMatch) {
        const rows = Array.from(tblMatch[1].matchAll(/<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/gi));
        const tableRows = rows.map((trM) => {
          const cells = Array.from(trM[1].matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/gi));
          return cells.map((tcM) => {
            const tcXml = tcM[1];
            const tcPr = tcXml.match(/<a:tcPr\b[^>]*>([\s\S]*?)<\/a:tcPr>/i)?.[1] || '';
            const fill = parseFillXml(tcPr, theme);
            const texts = extractParagraphsFromSlideXml(tcXml);
            const textColorMatch = parseFillXml(
              tcXml.match(/<a:rPr\b[^>]*>([\s\S]*?)<\/a:rPr>/i)?.[1] || '',
              theme
            );
            const isBold = /<a:rPr\b[^>]*b="(1|true)"/i.test(tcXml);
            const algn = tcXml.match(/<a:pPr\b[^>]*algn="([^"]+)"/i)?.[1];
            const align: 'left' | 'center' | 'right' =
              algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left';
            const lineText = texts.join(' ').trim();
            if (lineText) plainLines.push(lineText);
            return {
              text: lineText,
              ...(fill.fillColor ? { fillColor: fill.fillColor } : {}),
              textColor: textColorMatch.fillColor || (fill.fillColor && isDarkHex(fill.fillColor) ? '#ffffff' : '#0f172a'),
              bold: isBold,
              align,
            };
          });
        });

        if (tableRows.length > 0) {
          elements.push({
            id: `${prefix}_tbl_${elements.length}`,
            kind: 'table',
            x: Math.round((offsetX + box.x * scaleX) * 10) / 10,
            y: Math.round((offsetY + box.y * scaleY) * 10) / 10,
            w: Math.round(box.w * scaleX * 10) / 10,
            h: Math.round(box.h * scaleY * 10) / 10,
            tableRows,
          });
        }
      }
      continue;
    }

    if (child.tagName === 'p:sp' || child.tagName === 'p:cxnSp') {
      const phMatch = child.xml.match(/<p:ph\b([^>]*)\/?>/i);
      if (skipPlaceholders && phMatch) continue;

      const phAttrs = phMatch ? `<ph ${phMatch[1]}>` : '';
      const phType = phAttrs ? (getAttr(phAttrs, 'type') || 'body').toLowerCase() : undefined;
      const phIdx = phAttrs ? getAttr(phAttrs, 'idx') || '' : '';
      const phDefault = phAttrs
        ? (phIdx ? placeholders.get(`idx:${phIdx}`) : undefined) ||
          (phType ? placeholders.get(`type:${phType}`) : undefined)
        : undefined;

      const box = parseXfrmBox(child.xml) || phDefault?.box;
      if (!box || box.w < 2 || box.h < 2) continue;

      const spPrXml = child.xml.match(/<p:spPr\b[^>]*>([\s\S]*?)<\/p:spPr>/i)?.[1] || '';
      const fill = parseFillXml(spPrXml, theme);
      const lnM = spPrXml.match(/<a:ln\b([^>]*)>([\s\S]*?)<\/a:ln>/i);
      const borderW = lnM?.[1] ? getAttr(`<ln ${lnM[1]}>`, 'w') : undefined;
      const borderFill = lnM?.[2] ? parseFillXml(lnM[2], theme) : {};

      const prst = spPrXml.match(/<a:prstGeom\b[^>]*prst="([^"]+)"/i)?.[1]?.toLowerCase() || 'rect';
      const shapeType: ParsedSlideCanvasElement['shapeType'] =
        child.tagName === 'p:cxnSp' || prst === 'line' || prst.includes('connector')
          ? 'line'
          : prst === 'ellipse'
          ? 'ellipse'
          : prst === 'roundrect'
          ? 'roundRect'
          : 'rect';

      const shapeIsDark = fill.fillColor ? isDarkHex(fill.fillColor) : slideIsDarkBg;
      const { paragraphs, verticalAlign, plainLines: spLines } = parseTextBody(
        child.xml,
        theme,
        phDefault,
        phType,
        shapeIsDark
      );
      plainLines.push(...spLines);

      const hasVisibleBox = Boolean(
        fill.fillColor ||
          fill.gradientCss ||
          borderFill.fillColor ||
          shapeType === 'line'
      );
      if (paragraphs.length === 0 && !hasVisibleBox) continue;

      elements.push({
        id: `${prefix}_sp_${elements.length}`,
        kind: 'shape',
        x: Math.round((offsetX + box.x * scaleX) * 10) / 10,
        y: Math.round((offsetY + box.y * scaleY) * 10) / 10,
        w: Math.round(box.w * scaleX * 10) / 10,
        h: Math.round(box.h * scaleY * 10) / 10,
        ...(box.rotDeg ? { rotDeg: box.rotDeg } : {}),
        shapeType,
        ...(fill.fillColor ? { fillColor: fill.fillColor } : {}),
        ...(typeof fill.fillOpacity === 'number' ? { fillOpacity: fill.fillOpacity } : {}),
        ...(fill.gradientCss ? { gradientCss: fill.gradientCss } : {}),
        ...(borderFill.fillColor ? { borderColor: borderFill.fillColor } : {}),
        ...(borderW ? { borderWidthPt: Math.max(0.75, Number(borderW) / EMU_PER_PT) } : {}),
        ...(paragraphs.length > 0 ? { paragraphs, verticalAlign } : {}),
      });
    }
  }

  return { elements, slideImages, plainLines };
}

async function parsePptxTheme(zip: JSZip): Promise<PptxTheme> {
  const defaultTheme: PptxTheme = {
    colors: {
      dk1: '#0f172a',
      lt1: '#ffffff',
      dk2: '#1e293b',
      lt2: '#f1f5f9',
      tx1: '#0f172a',
      bg1: '#ffffff',
      tx2: '#334155',
      bg2: '#f8fafc',
      accent1: '#2563eb',
      accent2: '#f97316',
      accent3: '#10b981',
      accent4: '#a855f7',
      accent5: '#06b6d4',
      accent6: '#eab308',
      hlink: '#2563eb',
      folhlink: '#7c3aed',
    },
    majorFont: 'system-ui, -apple-system, sans-serif',
    minorFont: 'system-ui, -apple-system, sans-serif',
  };

  const themeFile = zip.files['ppt/theme/theme1.xml'];
  if (!themeFile) return defaultTheme;
  const xml = await themeFile.async('string');

  const keys = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  for (const k of keys) {
    const blockM = xml.match(new RegExp(`<a:${k}\\b[^>]*>([\\s\\S]*?)<\\/a:${k}>`, 'i'));
    if (blockM) {
      const srgb = blockM[1].match(/<a:srgbClr\b[^>]*val="([0-9a-f]{6})"/i)?.[1];
      const sys = blockM[1].match(/<a:sysClr\b[^>]*lastClr="([0-9a-f]{6})"/i)?.[1];
      if (srgb || sys) {
        defaultTheme.colors[k.toLowerCase()] = `#${(srgb || sys)!.toLowerCase()}`;
      }
    }
  }
  defaultTheme.colors.bg1 = defaultTheme.colors.lt1;
  defaultTheme.colors.tx1 = defaultTheme.colors.dk1;
  defaultTheme.colors.bg2 = defaultTheme.colors.lt2;
  defaultTheme.colors.tx2 = defaultTheme.colors.dk2;

  const majM = xml.match(/<a:majorFont\b[^>]*>[\s\S]*?<a:latin\b[^>]*typeface="([^"]+)"/i);
  const minM = xml.match(/<a:minorFont\b[^>]*>[\s\S]*?<a:latin\b[^>]*typeface="([^"]+)"/i);
  if (majM?.[1]) defaultTheme.majorFont = `${majM[1]}, system-ui, sans-serif`;
  if (minM?.[1]) defaultTheme.minorFont = `${minM[1]}, system-ui, sans-serif`;

  return defaultTheme;
}

function readPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function parseOdpLengthToPt(val?: string): number | null {
  if (!val) return null;
  const m = val.trim().match(/^(-?\d+(?:\.\d+)?)(cm|mm|in|pt|px)?$/i);
  if (!m) return null;
  const num = Number(m[1]);
  const unit = (m[2] || 'pt').toLowerCase();
  if (unit === 'cm') return num * 28.3465;
  if (unit === 'mm') return num * 2.83465;
  if (unit === 'in') return num * 72;
  if (unit === 'px') return num * 0.75;
  return num;
}

function extractLegacyPptSlides(buffer: Buffer): {
  slides: Array<{ texts: string[] }>;
  images: Array<{ ext: string; data: Buffer }>;
} {
  // Scan PPT binary records for TextCharsAtom (0x0FA0 UTF-16LE) and TextBytesAtom (0x0FA8 Latin1),
  // grouping texts when SlidePersistAtom (0x03F3) or Slide container (0x03EE) appears.
  const slides: Array<{ texts: string[] }> = [];
  let currentTexts: string[] = [];

  for (let offset = 0; offset + 8 <= buffer.length; ) {
    const recType = buffer.readUInt16LE(offset + 2);
    const recLen = buffer.readUInt32LE(offset + 4);
    const recVer = buffer.readUInt16LE(offset) & 0x0f;

    if (recLen > buffer.length - offset - 8 || recLen > 16 * 1024 * 1024) {
      offset += 2;
      continue;
    }

    if (recType === 0x03ee || recType === 0x03f3) {
      if (currentTexts.length > 0) {
        slides.push({ texts: currentTexts });
        currentTexts = [];
      }
      offset += 8;
      continue;
    }

    if (recVer === 0x0f) {
      offset += 8;
      continue;
    }

    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + recLen;
    if (recType === 0x0fa0 && recLen >= 2) {
      const txt = buffer
        .subarray(payloadStart, payloadEnd)
        .toString('utf16le')
        .replace(/[\r\u000b]+/g, '\n')
        .replace(/[^\x20-\x7E\xA0-\xFF\n\u2019\u2013\u2014€]/g, '')
        .trim();
      if (txt.length >= 2) currentTexts.push(txt);
    } else if (recType === 0x0fa8 && recLen >= 2) {
      const txt = buffer
        .subarray(payloadStart, payloadEnd)
        .toString('latin1')
        .replace(/[\r\u000b]+/g, '\n')
        .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
        .trim();
      if (txt.length >= 2) currentTexts.push(txt);
    }
    offset = payloadEnd;
  }
  if (currentTexts.length > 0) {
    slides.push({ texts: currentTexts });
  }

  // Fallback UTF-16LE scan if OLE2 directory sectors fragmented records
  if (slides.length === 0) {
    const rawUtf16 = buffer.toString('utf16le');
    const chunks = (rawUtf16.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 ,.;:!?'"()\-/%€$]{4,180}/g) || [])
      .map((s) => s.trim())
      .filter((s) => /[A-Za-zÀ-ÿ]{3,}/.test(s) && !/Microsoft|PowerPoint|Arial|Calibri|Times New Roman|Slide Master/i.test(s));
    if (chunks.length > 0) {
      for (let i = 0; i < chunks.length; i += 6) {
        slides.push({ texts: chunks.slice(i, i + 6) });
      }
    }
  }

  // Extract embedded PNG images from binary stream if present
  const images: Array<{ ext: string; data: Buffer }> = [];
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const iendSig = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  let searchIdx = 0;
  while (images.length < 15) {
    const start = buffer.indexOf(pngSig, searchIdx);
    if (start === -1) break;
    const end = buffer.indexOf(iendSig, start + 8);
    if (end === -1 || end - start > 5 * 1024 * 1024) break;
    images.push({ ext: '.png', data: buffer.subarray(start, end + 8) });
    searchIdx = end + 8;
  }

  return { slides, images };
}

export function generateSlideIllustrationSvg(params: {
  title: string;
  subtitle?: string;
  topic?: string;
  slideNumber: number;
  sectionHeading?: string;
  accentColor: string;
  seed: number;
  uploadsDir: string;
}): string {
  const { title, subtitle, topic, slideNumber, sectionHeading, accentColor, seed, uploadsDir } = params;
  const acc = /^#[0-9a-f]{3,6}$/i.test(accentColor)
    ? accentColor
    : SLIDE_PALETTE[slideNumber % SLIDE_PALETTE.length];
  const sec = SLIDE_PALETTE[(slideNumber + 2) % SLIDE_PALETTE.length];
  const safeTitle = escXml((sectionHeading || title || 'Diapositive').slice(0, 44));
  const safeSub = escXml((subtitle || topic || `Section ${slideNumber}`).slice(0, 58));

  const bars = Array.from({ length: 6 }, (_, i) => {
    const h = 38 + ((seed + slideNumber * 29 + i * 47) % 115);
    const x = 440 + i * 48;
    const y = 310 - h;
    return `<rect x="${x}" y="${y}" width="30" height="${h}" rx="7" fill="${i % 2 === 0 ? acc : sec}" opacity="${(0.55 + (i % 3) * 0.14).toFixed(2)}"/>`;
  }).join('');

  const nodes = Array.from({ length: 4 }, (_, i) => {
    const cx = 110 + i * 74;
    const cy = 225 + (i % 2 === 0 ? -24 : 24);
    return `<circle cx="${cx}" cy="${cy}" r="18" fill="#0b1220" stroke="${i % 2 === 0 ? acc : sec}" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="6" fill="${acc}"/>`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0a1020"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#050811"/>
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="32%" r="55%">
      <stop offset="0%" stop-color="${acc}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${acc}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect width="800" height="450" fill="url(#glow)"/>
  <rect x="40" y="38" width="128" height="28" rx="14" fill="${acc}" fill-opacity="0.2" stroke="${acc}" stroke-opacity="0.6"/>
  <text x="104" y="56" font-family="monospace" font-size="13" font-weight="700" fill="${acc}" text-anchor="middle">SLIDE ${slideNumber}</text>
  <text x="40" y="106" font-family="system-ui,sans-serif" font-size="26" font-weight="800" fill="#ffffff">${safeTitle}</text>
  <text x="40" y="136" font-family="system-ui,sans-serif" font-size="15" fill="#94a3b8">${safeSub}</text>
  <path d="M110 201 L184 249 L258 201 L332 249" fill="none" stroke="${sec}" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.8"/>
  ${nodes}
  <rect x="415" y="160" width="340" height="175" rx="18" fill="#070b14" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.1"/>
  ${bars}
  <line x1="432" y1="312" x2="736" y2="312" stroke="#475569" stroke-width="1.5"/>
</svg>`;

  const fileName = `ppt_vis_${slideNumber}_${Math.abs(seed).toString(36)}_${Date.now().toString(36)}.svg`;
  try {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, fileName), svg, 'utf8');
    return `/uploads/${fileName}`;
  } catch {
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  }
}

export async function parsePresentationFileBuffer(params: {
  buffer: Buffer;
  filename: string;
  accentColor: string;
  uploadsDir: string;
}): Promise<{
  deckTitle: string;
  topic: string;
  slides: ParsedSlide[];
  extractedImagesCount: number;
  sourceFormat: string;
}> {
  const { buffer, filename, accentColor, uploadsDir } = params;
  const decodedName = (() => {
    try {
      return decodeURIComponent(filename);
    } catch {
      return filename;
    }
  })();
  const cleanName = path.basename(decodedName || 'Presentation').replace(/\.[^/.]+$/, '');
  const ext = path.extname(decodedName || '').toLowerCase();
  const baseAccent = /^#[0-9a-f]{3,6}$/i.test(accentColor) ? accentColor : '#06b6d4';

  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  let extractedImagesCount = 0;

  if (ext === '.pptx' || ext === '.ppsx') {
    const zip = await JSZip.loadAsync(buffer);
    const theme = await parsePptxTheme(zip);
    const mediaCache = new Map<string, string>();

    // Determine exact slide dimensions and presentation slide order
    let widthPt = 960;
    let heightPt = 540;
    const orderedSlidePaths: string[] = [];

    if (zip.files['ppt/presentation.xml']) {
      const presXml = await zip.files['ppt/presentation.xml'].async('string');
      const sldSzM = presXml.match(/<p:sldSz\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/i);
      if (sldSzM) {
        widthPt = Math.max(300, Math.round((Number(sldSzM[1]) / EMU_PER_PT) * 10) / 10);
        heightPt = Math.max(200, Math.round((Number(sldSzM[2]) / EMU_PER_PT) * 10) / 10);
      }
      const presRels = await resolveRelMap(zip, 'ppt/_rels/presentation.xml.rels', 'ppt');
      const sldIds = Array.from(presXml.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/gi));
      for (const m of sldIds) {
        const rel = presRels.get(m[1]);
        if (rel && zip.files[rel.target]) {
          orderedSlidePaths.push(rel.target);
        }
      }
    }

    const slideFiles =
      orderedSlidePaths.length > 0
        ? orderedSlidePaths
        : Object.keys(zip.files)
            .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
            .sort((a, b) => {
              const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
              const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
              return na - nb;
            });

    const slides: ParsedSlide[] = [];

    for (let i = 0; i < slideFiles.length; i++) {
      const slidePath = slideFiles[i];
      const slideFileName = path.posix.basename(slidePath);
      const slideXml = await zip.files[slidePath].async('string');
      const relPath = `ppt/slides/_rels/${slideFileName}.rels`;
      const slideRelMap = await resolveRelMap(zip, relPath, 'ppt/slides');

      // Find linked SlideLayout and SlideMaster
      let layoutXml = '';
      let layoutRelMap = new Map<string, { target: string; type: string }>();
      let masterXml = '';
      let masterRelMap = new Map<string, { target: string; type: string }>();

      for (const rel of slideRelMap.values()) {
        if (/slideLayout\d+\.xml$/i.test(rel.target) && zip.files[rel.target]) {
          layoutXml = await zip.files[rel.target].async('string');
          const layoutName = path.posix.basename(rel.target);
          layoutRelMap = await resolveRelMap(
            zip,
            `ppt/slideLayouts/_rels/${layoutName}.rels`,
            'ppt/slideLayouts'
          );
          for (const lRel of layoutRelMap.values()) {
            if (/slideMaster\d+\.xml$/i.test(lRel.target) && zip.files[lRel.target]) {
              masterXml = await zip.files[lRel.target].async('string');
              const masterName = path.posix.basename(lRel.target);
              masterRelMap = await resolveRelMap(
                zip,
                `ppt/slideMasters/_rels/${masterName}.rels`,
                'ppt/slideMasters'
              );
              break;
            }
          }
          break;
        }
      }

      // Inherit real background from slide -> layout -> master -> #ffffff
      const bg =
        (await parseBackgroundFromXml(
          slideXml,
          slideRelMap,
          zip,
          theme,
          uploadsDir,
          mediaCache,
          `ppt_bg_s${i + 1}`
        )) ||
        (layoutXml
          ? await parseBackgroundFromXml(
              layoutXml,
              layoutRelMap,
              zip,
              theme,
              uploadsDir,
              mediaCache,
              `ppt_bg_l${i + 1}`
            )
          : null) ||
        (masterXml
          ? await parseBackgroundFromXml(
              masterXml,
              masterRelMap,
              zip,
              theme,
              uploadsDir,
              mediaCache,
              `ppt_bg_m${i + 1}`
            )
          : null) || { backgroundColor: '#ffffff' };

      const slideIsDarkBg = isDarkHex(bg.backgroundColor);

      // Build placeholder defaults map (master first, then layout overrides)
      const placeholders = new Map<string, PlaceholderDefault>();
      if (masterXml) {
        for (const [k, v] of parsePlaceholderMap(masterXml, theme).entries()) {
          placeholders.set(k, v);
        }
      }
      if (layoutXml) {
        for (const [k, v] of parsePlaceholderMap(layoutXml, theme).entries()) {
          const prev = placeholders.get(k);
          placeholders.set(k, {
            box: v.box || prev?.box || null,
            defaultFontSizePt: v.defaultFontSizePt || prev?.defaultFontSizePt,
            defaultAlign: v.defaultAlign || prev?.defaultAlign,
            defaultColor: v.defaultColor || prev?.defaultColor,
            defaultBold: v.defaultBold ?? prev?.defaultBold,
          });
        }
      }

      const showMasterSp = !/showMasterSp="0"/i.test(slideXml);
      const allElements: ParsedSlideCanvasElement[] = [];
      const allSlideImages: string[] = [];

      if (showMasterSp && masterXml) {
        const mTree = masterXml.match(/<p:spTree\b[^>]*>([\s\S]*)<\/p:spTree>/i)?.[1] || '';
        const mParsed = await parseTreeElements({
          treeXml: mTree,
          relMap: masterRelMap,
          zip,
          theme,
          placeholders,
          slideIsDarkBg,
          uploadsDir,
          mediaCache,
          prefix: `m${i + 1}`,
          skipPlaceholders: true,
        });
        allElements.push(...mParsed.elements);
      }

      if (showMasterSp && layoutXml) {
        const lTree = layoutXml.match(/<p:spTree\b[^>]*>([\s\S]*)<\/p:spTree>/i)?.[1] || '';
        const lParsed = await parseTreeElements({
          treeXml: lTree,
          relMap: layoutRelMap,
          zip,
          theme,
          placeholders,
          slideIsDarkBg,
          uploadsDir,
          mediaCache,
          prefix: `l${i + 1}`,
          skipPlaceholders: true,
        });
        allElements.push(...lParsed.elements);
      }

      const sTree = slideXml.match(/<p:spTree\b[^>]*>([\s\S]*)<\/p:spTree>/i)?.[1] || '';
      const sParsed = await parseTreeElements({
        treeXml: sTree,
        relMap: slideRelMap,
        zip,
        theme,
        placeholders,
        slideIsDarkBg,
        uploadsDir,
        mediaCache,
        prefix: `s${i + 1}`,
        skipPlaceholders: false,
      });
      allElements.push(...sParsed.elements);
      allSlideImages.push(...sParsed.slideImages);

      // Extract speaker notes
      let notesText = '';
      for (const rel of slideRelMap.values()) {
        if (/notesSlide\d+\.xml$/i.test(rel.target) && zip.files[rel.target]) {
          const noteXml = await zip.files[rel.target].async('string');
          notesText = extractParagraphsFromSlideXml(noteXml).join(' ').trim();
          break;
        }
      }

      extractedImagesCount = mediaCache.size;
      const lines = sParsed.plainLines.length > 0 ? sParsed.plainLines : extractParagraphsFromSlideXml(slideXml);
      const title = lines[0] || `Diapositive ${i + 1}`;
      const restLines = lines.slice(1);
      const subtitle = restLines.length > 0 && restLines[0].length <= 95 ? restLines[0] : undefined;
      const bodyLines = subtitle ? restLines.slice(1) : restLines;

      slides.push({
        id: `pptx_${i + 1}_${Date.now().toString(36)}`,
        slideNumber: i + 1,
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(bodyLines.length > 0 ? { bodyText: bodyLines.join('\n\n') } : {}),
        bulletPoints: [],
        sections: [],
        ...(allSlideImages[0] ? { imageUrl: allSlideImages[0] } : {}),
        ...(notesText ? { speakerNotes: notesText } : {}),
        themeColor: theme.colors.accent1 || baseAccent,
        canvas: {
          widthPt,
          heightPt,
          ...(bg.backgroundColor ? { backgroundColor: bg.backgroundColor } : {}),
          ...(bg.backgroundGradient ? { backgroundGradient: bg.backgroundGradient } : {}),
          ...(bg.backgroundImageUrl ? { backgroundImageUrl: bg.backgroundImageUrl } : {}),
          sourceFormat: ext.replace('.', ''),
          elements: allElements,
        },
      });
    }

    if (slides.length > 0) {
      return {
        deckTitle: cleanName || slides[0].title,
        topic: cleanName,
        slides,
        extractedImagesCount,
        sourceFormat: ext.replace('.', ''),
      };
    }
  } else if (ext === '.pdf') {
    const stamp = Date.now().toString(36);
    const tmpPdfPath = path.join(os.tmpdir(), `ms_ppt_${stamp}.pdf`);
    const outPattern = path.join(uploadsDir, `ppt_pdf_${stamp}_%03d.png`);
    fs.writeFileSync(tmpPdfPath, buffer);

    try {
      await execFileAsync(
        'gs',
        [
          '-dSAFER',
          '-dBATCH',
          '-dNOPAUSE',
          '-sDEVICE=png16m',
          '-r144',
          '-dFirstPage=1',
          '-dLastPage=40',
          `-sOutputFile=${outPattern}`,
          tmpPdfPath,
        ],
        { timeout: 30000 }
      );
    } catch (gsErr) {
      console.warn('Ghostscript render fallback:', gsErr);
    } finally {
      try {
        if (fs.existsSync(tmpPdfPath)) fs.unlinkSync(tmpPdfPath);
      } catch {
        // ignore cleanup error
      }
    }

    const renderedFiles = fs
      .readdirSync(uploadsDir)
      .filter((f) => f.startsWith(`ppt_pdf_${stamp}_`) && f.endsWith('.png'))
      .sort();

    if (renderedFiles.length > 0) {
      const slides: ParsedSlide[] = renderedFiles.map((fileName, idx) => {
        const fullPath = path.join(uploadsDir, fileName);
        const pngBuf = fs.readFileSync(fullPath);
        const dims = readPngDimensions(pngBuf);
        const aspectW = dims ? Math.round((dims.width / 2) * 10) / 10 : 960;
        const aspectH = dims ? Math.round((dims.height / 2) * 10) / 10 : 540;
        const url = `/uploads/${fileName}`;
        return {
          id: `pdf_page_${idx + 1}_${stamp}`,
          slideNumber: idx + 1,
          title: `${cleanName} — Page ${idx + 1}`,
          bulletPoints: [],
          sections: [],
          imageUrl: url,
          themeColor: baseAccent,
          canvas: {
            widthPt: Math.max(300, aspectW),
            heightPt: Math.max(200, aspectH),
            backgroundColor: '#ffffff',
            renderedImageUrl: url,
            sourceFormat: 'pdf',
            elements: [],
          },
        };
      });

      return {
        deckTitle: cleanName,
        topic: cleanName,
        slides,
        extractedImagesCount: slides.length,
        sourceFormat: 'pdf',
      };
    }
  } else if (ext === '.odp') {
    const zip = await JSZip.loadAsync(buffer);
    const contentXml = zip.files['content.xml'] ? await zip.files['content.xml'].async('string') : '';
    const stylesXml = zip.files['styles.xml'] ? await zip.files['styles.xml'].async('string') : '';
    const pagePropsM = stylesXml.match(/<style:page-layout-properties\b([^>]*)\/?>/i);
    const widthPt =
      (pagePropsM && parseOdpLengthToPt(getAttr(`<p ${pagePropsM[1]}>`, 'fo:page-width'))) || 793.7;
    const heightPt =
      (pagePropsM && parseOdpLengthToPt(getAttr(`<p ${pagePropsM[1]}>`, 'fo:page-height'))) || 446.5;

    const pages = contentXml.match(/<draw:page\b[^>]*>[\s\S]*?<\/draw:page>/gi) || [];
    const mediaCache = new Map<string, string>();
    const slides: ParsedSlide[] = [];

    for (let i = 0; i < pages.length; i++) {
      const pageXml = pages[i];
      const frames = pageXml.match(/<draw:frame\b[^>]*>[\s\S]*?<\/draw:frame>/gi) || [];
      const elements: ParsedSlideCanvasElement[] = [];
      const plainLines: string[] = [];
      const slideImgs: string[] = [];

      for (let f = 0; f < frames.length; f++) {
        const frameXml = frames[f];
        const frameTag = frameXml.match(/<draw:frame\b[^>]*>/i)?.[0] || '';
        const x = parseOdpLengthToPt(getAttr(frameTag, 'svg:x')) ?? 40;
        const y = parseOdpLengthToPt(getAttr(frameTag, 'svg:y')) ?? 40 + f * 60;
        const w = parseOdpLengthToPt(getAttr(frameTag, 'svg:width')) ?? widthPt - 80;
        const h = parseOdpLengthToPt(getAttr(frameTag, 'svg:height')) ?? 80;

        const imgM = frameXml.match(/<draw:image\b[^>]*xlink:href="([^"]+)"/i);
        if (imgM) {
          const url = await extractMediaAsset(zip, imgM[1], uploadsDir, `odp_s${i + 1}`, mediaCache);
          if (url) {
            slideImgs.push(url);
            elements.push({
              id: `odp_img_${i + 1}_${f}`,
              kind: 'image',
              x,
              y,
              w,
              h,
              imageUrl: url,
            });
            continue;
          }
        }

        const pList = Array.from(frameXml.matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi))
          .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        if (pList.length > 0) {
          plainLines.push(...pList);
          elements.push({
            id: `odp_txt_${i + 1}_${f}`,
            kind: 'shape',
            shapeType: 'rect',
            x,
            y,
            w,
            h,
            paragraphs: pList.map((txt, pIdx) => ({
              align: f === 0 && pIdx === 0 ? 'center' : 'left',
              runs: [
                {
                  text: txt,
                  color: '#0f172a',
                  fontSizePt: f === 0 && pIdx === 0 ? 32 : 18,
                  bold: f === 0 && pIdx === 0,
                },
              ],
            })),
          });
        }
      }

      slides.push({
        id: `odp_${i + 1}_${Date.now().toString(36)}`,
        slideNumber: i + 1,
        title: plainLines[0] || `${cleanName} — Diapositive ${i + 1}`,
        bodyText: plainLines.slice(1).join('\n\n') || undefined,
        bulletPoints: [],
        sections: [],
        ...(slideImgs[0] ? { imageUrl: slideImgs[0] } : {}),
        themeColor: baseAccent,
        canvas: {
          widthPt,
          heightPt,
          backgroundColor: '#ffffff',
          sourceFormat: 'odp',
          elements,
        },
      });
    }

    if (slides.length > 0) {
      return {
        deckTitle: cleanName,
        topic: cleanName,
        slides,
        extractedImagesCount: mediaCache.size,
        sourceFormat: 'odp',
      };
    }
  } else if (ext === '.ppt') {
    const extracted = extractLegacyPptSlides(buffer);
    const savedImageUrls: string[] = [];
    for (let i = 0; i < extracted.images.length; i++) {
      const img = extracted.images[i];
      const name = `ppt_legacy_${i + 1}_${Date.now().toString(36)}${img.ext}`;
      fs.writeFileSync(path.join(uploadsDir, name), img.data);
      savedImageUrls.push(`/uploads/${name}`);
    }

    if (extracted.slides.length > 0 || savedImageUrls.length > 0) {
      const count = Math.max(extracted.slides.length, savedImageUrls.length);
      const slides: ParsedSlide[] = Array.from({ length: count }, (_, idx) => {
        const lines = (extracted.slides[idx]?.texts || [])
          .flatMap((block) => block.split('\n'))
          .map((l) => l.trim())
          .filter(Boolean);
        const imgUrl = savedImageUrls[idx];
        const elements: ParsedSlideCanvasElement[] = [];

        if (lines[0]) {
          elements.push({
            id: `ppt_leg_title_${idx}`,
            kind: 'shape',
            shapeType: 'rect',
            x: 56,
            y: 44,
            w: 848,
            h: 88,
            paragraphs: [
              {
                align: 'left',
                runs: [{ text: lines[0], color: '#0f172a', fontSizePt: 34, bold: true }],
              },
            ],
          });
        }

        const bodyLines = lines.slice(1);
        if (bodyLines.length > 0) {
          elements.push({
            id: `ppt_leg_body_${idx}`,
            kind: 'shape',
            shapeType: 'rect',
            x: 56,
            y: 148,
            w: imgUrl ? 470 : 848,
            h: 340,
            paragraphs: bodyLines.map((line) => ({
              align: 'left',
              bullet: '•',
              runs: [{ text: line, color: '#1e293b', fontSizePt: 20 }],
            })),
          });
        }

        if (imgUrl) {
          elements.push({
            id: `ppt_leg_img_${idx}`,
            kind: 'image',
            x: bodyLines.length > 0 ? 548 : 80,
            y: 148,
            w: bodyLines.length > 0 ? 356 : 800,
            h: 340,
            imageUrl: imgUrl,
          });
        }

        return {
          id: `ppt_${idx + 1}_${Date.now().toString(36)}`,
          slideNumber: idx + 1,
          title: lines[0] || `${cleanName} — Diapositive ${idx + 1}`,
          bodyText: bodyLines.join('\n\n') || undefined,
          bulletPoints: [],
          sections: [],
          ...(imgUrl ? { imageUrl: imgUrl } : {}),
          themeColor: baseAccent,
          canvas: {
            widthPt: 960,
            heightPt: 540,
            backgroundColor: '#ffffff',
            sourceFormat: 'ppt',
            elements,
          },
        };
      });

      return {
        deckTitle: cleanName,
        topic: cleanName,
        slides,
        extractedImagesCount: savedImageUrls.length,
        sourceFormat: 'ppt',
      };
    }
  }

  throw new Error(
    `Impossible d'extraire les diapositives de « ${decodedName} ». Utilisez de préférence un fichier .pptx ou .pdf exporté depuis PowerPoint.`
  );
}

export function buildStructuredDeckFromTopic(params: {
  title: string;
  topic: string;
  slideCount: number;
  sectionsPerSlide: number;
  accentColor: string;
  lang: string;
  uploadsDir: string;
}): ParsedSlide[] {
  const safeSlideCount = Math.max(1, Math.min(30, Math.floor(Number(params.slideCount) || 4)));
  const safeSectionCount = Math.max(1, Math.min(12, Math.floor(Number(params.sectionsPerSlide) || 2)));
  const cleanTitle = String(params.title || '').trim() || 'Présentation Interactive';
  const cleanTopic = String(params.topic || '').trim() || cleanTitle;
  const isEn = params.lang === 'en';
  const seedBase = Array.from(cleanTitle + cleanTopic).reduce((a, c) => (a * 33 + c.charCodeAt(0)) | 0, 17);

  const stageNamesFr = [
    'Vue d’ensemble & Contexte',
    'Enjeux & Analyse détaillée',
    'Architecture & Méthodologie',
    'Exemples concrets & Données',
    'Stratégie & Déploiement',
    'Bilan & Perspectives d’avenir',
  ];
  const stageNamesEn = [
    'Overview & Context',
    'Challenges & Deep Analysis',
    'Architecture & Methodology',
    'Concrete Examples & Data',
    'Strategy & Rollout',
    'Takeaways & Next Steps',
  ];

  const sectionThemesFr = [
    'Idée directrice',
    'Données & Faits clés',
    'Mise en pratique',
    'Impact mesuré',
    'Points d’attention',
    'Recommandation',
  ];
  const sectionThemesEn = [
    'Core Insight',
    'Key Data & Facts',
    'Practical Application',
    'Measured Impact',
    'Watchouts',
    'Recommendation',
  ];

  const slides: ParsedSlide[] = [];

  for (let i = 0; i < safeSlideCount; i++) {
    const sNum = i + 1;
    const color =
      i === 0 && /^#[0-9a-f]{3,6}$/i.test(params.accentColor)
        ? params.accentColor
        : SLIDE_PALETTE[i % SLIDE_PALETTE.length];
    const stageTitle = isEn
      ? stageNamesEn[i % stageNamesEn.length]
      : stageNamesFr[i % stageNamesFr.length];

    const slideTitle =
      sNum === 1
        ? cleanTitle
        : sNum === safeSlideCount && safeSlideCount > 2
        ? `Conclusion : ${cleanTopic}`
        : `${stageTitle} — ${cleanTopic}`;

    const subtitle = isEn
      ? `Part ${sNum} of ${safeSlideCount} · ${cleanTopic}`
      : `Partie ${sNum} sur ${safeSlideCount} · ${cleanTopic}`;

    const heroImage = generateSlideIllustrationSvg({
      title: slideTitle,
      subtitle,
      topic: cleanTopic,
      slideNumber: sNum,
      accentColor: color,
      seed: seedBase + sNum * 97,
      uploadsDir: params.uploadsDir,
    });

    const sections: ParsedSlideSection[] = [];
    for (let j = 0; j < safeSectionCount; j++) {
      const secHeadingBase = isEn
        ? sectionThemesEn[j % sectionThemesEn.length]
        : sectionThemesFr[j % sectionThemesFr.length];
      const heading = `${secHeadingBase} (${sNum}.${j + 1})`;
      const body = isEn
        ? `On ${cleanTopic}, ${secHeadingBase.toLowerCase()} establishes clear priorities for stage ${sNum}: concrete deliverables, measurable milestones, and transparent visual metrics shared across the team.`
        : `Concernant « ${cleanTopic} », le volet « ${secHeadingBase.toLowerCase()} » précise les actions concrètes de l’étape ${sNum} : objectifs vérifiables, exemples réels et indicateurs visuels directement exploitables.`;

      const secImage =
        j === 0 || safeSectionCount <= 3
          ? generateSlideIllustrationSvg({
              title: slideTitle,
              subtitle: heading,
              topic: cleanTopic,
              slideNumber: sNum,
              sectionHeading: heading,
              accentColor: SLIDE_PALETTE[(i + j + 1) % SLIDE_PALETTE.length],
              seed: seedBase + sNum * 131 + j * 41,
              uploadsDir: params.uploadsDir,
            })
          : undefined;

      sections.push({
        id: `gen_s${sNum}_sec${j + 1}_${Date.now().toString(36)}`,
        heading,
        body,
        ...(secImage ? { imageUrl: secImage, imageCaption: heading } : {}),
      });
    }

    const bodyText = isEn
      ? `This slide breaks down "${cleanTopic}" across ${safeSectionCount} structured section${safeSectionCount > 1 ? 's' : ''}, combining editorial prose and custom visual diagrams.`
      : `Cette diapositive développe « ${cleanTopic} » en ${safeSectionCount} section${safeSectionCount > 1 ? 's' : ''} structurée${safeSectionCount > 1 ? 's' : ''}, alliant texte rédactionnel détaillé et schémas visuels dédiés.`;

    slides.push({
      id: `gen_s_${sNum}_${Date.now().toString(36)}`,
      slideNumber: sNum,
      title: slideTitle,
      subtitle,
      bodyText,
      bulletPoints: sections.slice(0, 4).map((s) => `${s.heading} : ${s.body.slice(0, 90)}…`),
      sections,
      imageUrl: heroImage,
      imageCaption: `${cleanTopic} · Slide ${sNum}`,
      speakerNotes: isEn
        ? `Present each of the ${safeSectionCount} sections clearly for slide ${sNum}.`
        : `Présenter clairement chacune des ${safeSectionCount} sections de la diapositive ${sNum}.`,
      themeColor: color,
    });
  }

  return slides;
}
