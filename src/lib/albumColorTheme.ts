import * as THREE from 'three';
import type { ThemeColors } from './themes';

export type DayNightMode = 'day' | 'night';

export interface ExtractedAlbumPalette {
  /** Whether the terrain itself should be pure Monochrome (Ink/Moonlight) */
  isMonochromeTerrain: boolean;
  /** Dominant terrain primary hue in [0, 1] */
  primaryH: number;
  primaryS: number;
  primaryL: number;
  /** Contrasting harmonic accent hue from the album cover (for pulse & sparkle blocks) */
  accentH: number;
  accentS: number;
  accentL: number;
  /** Preview hex of the primary/accent pigment for HUD indicator */
  previewHex: string;
}

const paletteCache = new Map<string, ExtractedAlbumPalette | null>();

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hueDistance(h1: number, h2: number) {
  const d = Math.abs(h1 - h2);
  return Math.min(d, 1 - d);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function sampleImageToPalette(img: HTMLImageElement): ExtractedAlbumPalette | null {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const BUCKET_COUNT = 36; // 10-degree resolution
  const buckets = Array.from({ length: BUCKET_COUNT }, () => ({
    areaWeight: 0,
    pixelCount: 0,
    sinH: 0,
    cosH: 0,
    sumS: 0,
    sumL: 0,
  }));

  let totalOpaquePixels = 0;
  let vividColorfulPixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    totalOpaquePixels += 1;

    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    // Ignore pure black/white and desaturated gray pixels for hue buckets,
    // while keeping them in totalOpaquePixels so B&W covers win cleanly by real area share!
    if (l < 0.08 || l > 0.92 || s < 0.16) continue;

    if (s >= 0.22 && l >= 0.10 && l <= 0.88) {
      vividColorfulPixels += 1;
    }

    const bucketIdx = Math.min(BUCKET_COUNT - 1, Math.floor(h * BUCKET_COUNT));
    // Gentle downweight on low-saturation skin-tone/muddy-brown zone (14deg - 43deg)
    // so atmospheric backgrounds (e.g., deep blue/cyan/crimson) aren't hijacked by portrait skin
    const isMutedSkinZone = h >= 0.038 && h <= 0.12 && s < 0.48;
    const skinPenalty = isMutedSkinZone ? 0.45 : 1.0;

    // Area-driven weighting with mild vividness tie-breaker
    const weight = (0.7 + s * 0.6) * (1 - Math.abs(l - 0.48) * 0.65) * skinPenalty;
    const angle = h * Math.PI * 2;
    const b = buckets[bucketIdx];
    b.areaWeight += weight;
    b.pixelCount += 1;
    b.sinH += Math.sin(angle) * weight;
    b.cosH += Math.cos(angle) * weight;
    b.sumS += s * weight;
    b.sumL += l * weight;
  }

  if (totalOpaquePixels === 0) return null;

  // Helper: find dominant hue window across all hue buckets
  const findDominantHue = () => {
    let bestScore = 0;
    let bestCenter = 0;
    for (let i = 0; i < BUCKET_COUNT; i++) {
      const prev = buckets[(i - 1 + BUCKET_COUNT) % BUCKET_COUNT];
      const curr = buckets[i];
      const next = buckets[(i + 1) % BUCKET_COUNT];
      const score = curr.areaWeight + (prev.areaWeight + next.areaWeight) * 0.55;
      if (score > bestScore) {
        bestScore = score;
        bestCenter = i;
      }
    }
    if (bestScore < 1.0) return null;
    const win = [
      (bestCenter - 1 + BUCKET_COUNT) % BUCKET_COUNT,
      bestCenter,
      (bestCenter + 1) % BUCKET_COUNT,
    ];
    let w = 0, sH = 0, cH = 0, sS = 0, sL = 0;
    for (const idx of win) {
      const b = buckets[idx];
      w += b.areaWeight;
      sH += b.sinH;
      cH += b.cosH;
      sS += b.sumS;
      sL += b.sumL;
    }
    let h = Math.atan2(sH, cH) / (Math.PI * 2);
    if (h < 0) h += 1;
    return { h, s: sS / w, l: sL / w, weight: w };
  };

  // If < 18% of the album cover is genuinely colorful, the TERRAIN stays pure Monochrome (Ink/Moonlight).
  // HOWEVER, if there is a small vivid focal color (>= 1.2% of pixels, e.g. 8 Mile's glowing amber sign),
  // we still capture THAT pop color for the Pulse & Sparkles so it creates an iconic contrast!
  if (vividColorfulPixels / totalOpaquePixels < 0.18) {
    if (vividColorfulPixels / totalOpaquePixels >= 0.012) {
      const pop = findDominantHue();
      if (pop) {
        const previewColor = new THREE.Color().setHSL(
          pop.h,
          clamp(pop.s, 0.58, 0.88),
          clamp(pop.l, 0.42, 0.56),
        );
        return {
          isMonochromeTerrain: true,
          primaryH: pop.h,
          primaryS: 0,
          primaryL: 0.5,
          accentH: pop.h,
          accentS: pop.s,
          accentL: pop.l,
          previewHex: `#${previewColor.getHexString()}`,
        };
      }
    }
    return null;
  }

  // Step 1: Dominant Primary Hue (H0) by largest area share (3-bucket 30-deg window)
  const dom = findDominantHue();
  if (!dom || dom.weight < 2.0) return null;
  const primaryH = dom.h;
  const primaryS = dom.s;
  const primaryL = dom.l;

  // Step 2: High-Contrast Harmonic Accent Candidate Pool around H0 (True 撞色 ONLY!)
  // Removed analogous +/-35deg so the pulse never blends into the same color as the terrain.
  // Keeps Triadic (+/-120deg), Split-Complementary (+/-150deg), and Complementary (+180deg).
  const harmonicOffsetsDeg = [120, -120, 150, -150, 180];
  const candidateWindow = 20 / 360;

  // Step 3: Vote by actual pixel share inside each contrasting harmonic zone on the album cover
  let bestAccent: {
    pixelCount: number;
    weight: number;
    h: number;
    s: number;
    l: number;
  } | null = null;

  for (const offsetDeg of harmonicOffsetsDeg) {
    const targetH = ((primaryH + offsetDeg / 360) % 1 + 1) % 1;
    let cPixels = 0;
    let cWeight = 0;
    let cSin = 0;
    let cCos = 0;
    let cS = 0;
    let cL = 0;

    for (let i = 0; i < BUCKET_COUNT; i++) {
      const b = buckets[i];
      if (b.areaWeight <= 0) continue;
      const bucketCenterH = (i + 0.5) / BUCKET_COUNT;
      if (hueDistance(bucketCenterH, targetH) <= candidateWindow) {
        cPixels += b.pixelCount;
        cWeight += b.areaWeight;
        cSin += b.sinH;
        cCos += b.cosH;
        cS += b.sumS;
        cL += b.sumL;
      }
    }

    if (cPixels > 0 && cWeight > 0) {
      let avgH = Math.atan2(cSin, cCos) / (Math.PI * 2);
      if (avgH < 0) avgH += 1;
      if (!bestAccent || cPixels > bestAccent.pixelCount) {
        bestAccent = {
          pixelCount: cPixels,
          weight: cWeight,
          h: avgH,
          s: cS / cWeight,
          l: cL / cWeight,
        };
      }
    }
  }

  const hasRealHarmonicAccent =
    bestAccent !== null && bestAccent.pixelCount >= Math.max(4, vividColorfulPixels * 0.02);

  // If cover is single-hue, synthesize a crisp Split-Complementary (+150deg) contrast color
  const accentH = hasRealHarmonicAccent ? bestAccent!.h : (primaryH + 150 / 360) % 1;
  const accentS = hasRealHarmonicAccent ? bestAccent!.s : clamp(primaryS * 0.95, 0.58, 0.86);
  const accentL = hasRealHarmonicAccent ? bestAccent!.l : 0.50;

  const previewColor = new THREE.Color().setHSL(
    primaryH,
    clamp(primaryS, 0.52, 0.82),
    clamp(primaryL, 0.38, 0.52),
  );

  return {
    isMonochromeTerrain: false,
    primaryH,
    primaryS,
    primaryL,
    accentH,
    accentS,
    accentL,
    previewHex: `#${previewColor.getHexString()}`,
  };
}

/**
 * Extracts a curated primary terrain hue + harmonic pulse accent hue from an album cover URL.
 * Automatically falls back to the local `/api/cover-proxy` if the CDN lacks CORS headers.
 */
export async function extractAlbumPalette(coverUrl: string): Promise<ExtractedAlbumPalette | null> {
  const url = String(coverUrl || '').trim();
  if (!url) return null;
  if (paletteCache.has(url)) {
    return paletteCache.get(url) ?? null;
  }

  const candidates: string[] = [url];
  if (/^https?:\/\//i.test(url)) {
    candidates.push(`/api/cover-proxy?url=${encodeURIComponent(url)}`);
  }

  for (const candidate of candidates) {
    try {
      const img = await loadImage(candidate);
      const palette = sampleImageToPalette(img);
      paletteCache.set(url, palette);
      return palette;
    } catch {
      // Try next candidate
    }
  }

  paletteCache.set(url, null);
  return null;
}

/**
 * Builds a unified Day (Porcelain White) or Night (Deep Obsidian) ThemeColors:
 * - Terrain (WarmCore + CoolCore) = cohesive monochrome gradient of the album's Dominant Primary Color
 * - Pulse & Surrounding Sparkle Blocks (uRippleColor) = winning Harmonic Accent from the album cover
 */
export function buildDayNightAlbumTheme(
  mode: DayNightMode,
  palette: ExtractedAlbumPalette | null,
): ThemeColors {
  if (mode === 'day') {
    // Monochrome / Dark-dominant album cover on Day Base:
    // Deep Ink Charcoal terrain + vivid pop pulse (extracted small-area pop color, or classic Vermilion Red contrast!)
    if (!palette || palette.isMonochromeTerrain) {
      const base = new THREE.Color('#f7f9fb');
      const warm = new THREE.Color('#181c22');
      const cool = new THREE.Color('#475261');
      const pulseAccent = palette
        ? new THREE.Color().setHSL(
            palette.accentH,
            clamp(palette.accentS * 1.1, 0.62, 0.88),
            palette.accentH > 0.11 && palette.accentH < 0.24 ? 0.42 : clamp(palette.accentL, 0.38, 0.50),
          )
        : new THREE.Color('#d93829'); // Classic Ink + Vermilion seal-red contrast
      return {
        id: 'adaptive-day',
        name: '日间 · 水墨撞色',
        uBaseColor1: base.clone(),
        uBaseColor2: new THREE.Color('#edf1f5'),
        uFogColor: base.clone(),
        uCoolCore: cool.clone(),
        uCoolEdge: cool.clone().lerp(base, 0.45),
        uWarmCore: warm.clone(),
        uWarmEdge: warm.clone().lerp(base, 0.35),
        uRippleColor: pulseAccent,
        uGlowIntensity: 1.0,
      };
    }

    // Porcelain white base with a subtle 2.5% tint of the album's primary hue
    const base = new THREE.Color().setHSL(palette.primaryH, 0.12, 0.985);
    const base2 = new THREE.Color().setHSL(palette.primaryH, 0.12, 0.955);

    // Unified single-hue terrain gradient: rich concentrated pigment at peaks, softer same-hue slope outside
    const isYellowish = palette.primaryH > 0.11 && palette.primaryH < 0.24;
    const peakL = isYellowish ? clamp(palette.primaryL * 0.65, 0.28, 0.36) : clamp(palette.primaryL * 0.85, 0.30, 0.44);
    const peakS = clamp(palette.primaryS * 1.05, 0.54, 0.84);
    const warm = new THREE.Color().setHSL(palette.primaryH, peakS, peakL);

    // Outer terrain slope: same primary hue (only +4deg drift), lighter and softer for seamless depth
    const slopeH = (palette.primaryH + 4 / 360) % 1;
    const cool = new THREE.Color().setHSL(slopeH, clamp(peakS * 0.68, 0.32, 0.56), clamp(peakL + 0.18, 0.48, 0.64));

    // Pulse & Sparkle Accent: harmonic accent color with crisp pigment density on porcelain white
    const isAccentYellow = palette.accentH > 0.11 && palette.accentH < 0.24;
    const accentL = isAccentYellow ? 0.38 : clamp(palette.accentL * 0.9, 0.36, 0.48);
    const accent = new THREE.Color().setHSL(
      palette.accentH,
      clamp(palette.accentS * 1.05, 0.56, 0.84),
      accentL,
    );

    return {
      id: 'adaptive-day',
      name: '日间 · 专辑映色',
      uBaseColor1: base.clone(),
      uBaseColor2: base2,
      uFogColor: base.clone(),
      uCoolCore: cool.clone(),
      uCoolEdge: cool.clone().lerp(base, 0.42),
      uWarmCore: warm.clone(),
      uWarmEdge: warm.clone().lerp(base, 0.32),
      uRippleColor: accent,
      uGlowIntensity: 1.04,
    };
  }

  // Monochrome / Dark-dominant album cover on Night Base:
  // Deep Obsidian + Moonlight White terrain + vivid pop pulse (extracted small-area pop color, or Vermilion Coral contrast!)
  if (!palette || palette.isMonochromeTerrain) {
    const base = new THREE.Color('#06080d');
    const base2 = new THREE.Color('#0d121c');
    const warm = new THREE.Color('#eef2f7');
    const cool = new THREE.Color('#8896a8');
    const pulseAccent = palette
      ? new THREE.Color().setHSL(
          palette.accentH,
          clamp(palette.accentS * 1.05, 0.64, 0.90),
          0.64,
        )
      : new THREE.Color('#f43f5e'); // Classic Moonlight White + Coral Crimson contrast
    return {
      id: 'adaptive-night',
      name: '夜间 · 月光撞色',
      uBaseColor1: base.clone(),
      uBaseColor2: base2,
      uFogColor: base.clone(),
      uCoolCore: cool.clone(),
      uCoolEdge: cool.clone().lerp(base, 0.45),
      uWarmCore: warm.clone(),
      uWarmEdge: new THREE.Color('#a0aec0'),
      uRippleColor: pulseAccent,
      uGlowIntensity: 1.08,
    };
  }

  // Deep obsidian base tinted gently (4%) by primary hue
  const base = new THREE.Color().setHSL(palette.primaryH, 0.28, 0.032);
  const base2 = new THREE.Color().setHSL(palette.primaryH, 0.30, 0.068);

  // Unified single-hue luminous terrain: vivid peaks + deeper same-hue outer slopes
  const peakS = clamp(palette.primaryS * 1.08, 0.64, 0.90);
  const peakL = clamp(palette.primaryL, 0.50, 0.62);
  const warm = new THREE.Color().setHSL(palette.primaryH, peakS, peakL);

  const slopeH = (palette.primaryH + 4 / 360) % 1;
  const cool = new THREE.Color().setHSL(slopeH, clamp(peakS * 0.85, 0.48, 0.76), clamp(peakL - 0.14, 0.34, 0.48));

  // Pulse & Sparkle Accent: harmonic accent color with refined luminous glow on dark obsidian
  const accent = new THREE.Color().setHSL(
    palette.accentH,
    clamp(palette.accentS * 0.95, 0.56, 0.84),
    0.68,
  );

  return {
    id: 'adaptive-night',
    name: '夜间 · 专辑映色',
    uBaseColor1: base.clone(),
    uBaseColor2: base2,
    uFogColor: base.clone(),
    uCoolCore: cool.clone(),
    uCoolEdge: cool.clone().lerp(base, 0.42),
    uWarmCore: warm.clone(),
    uWarmEdge: warm.clone().lerp(base, 0.32),
    uRippleColor: accent,
    uGlowIntensity: 1.15,
  };
}
