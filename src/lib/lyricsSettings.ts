export type LyricsPosition = 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
export type LyricsTriggerBand = 'subBass' | 'bass' | 'lowMid' | 'mid' | 'highMid' | 'presence' | 'brilliance' | 'air';
export type LyricsFontFamily = 'serif' | 'sans-serif';
export type LyricsTranslationMode = 'bilingual' | 'original' | 'translation';
export type LyricsTextAlign = 'left' | 'center' | 'right';
export type LyricsStyleType =
  | 'songyancai'
  | 'dynamic-bounce'
  | 'spatial-wall'
  | 'title-card'
  | 'focus-plane'
  | 'editorial-margin';
import { clampMaxCharsPerLine } from './lyricLineWrapping';

export const MAX_CHARS_PER_LINE_MIN = 8;
export const MAX_CHARS_PER_LINE_MAX = 48;
export const DEFAULT_MAX_CHARS_PER_LINE = 24;
export const SPATIAL_ORBIT_OFFSET_MIN = -180;
export const SPATIAL_ORBIT_OFFSET_MAX = 180;
export const DEFAULT_SPATIAL_ORBIT_OFFSET = 0;
export const LYRIC_LINE_GAP_MIN = -40;
export const LYRIC_LINE_GAP_MAX = 120;
export const DEFAULT_LYRIC_LINE_GAP = 18;
export const LYRIC_TRANSLATION_GAP_MIN = -20;
export const LYRIC_TRANSLATION_GAP_MAX = 40;
export const DEFAULT_LYRIC_TRANSLATION_GAP = 4;

export interface LyricStyleConfig {
  activeFontSize: number;
  inactiveFontSize: number;
  maxCharsPerLine: number;
  lineGap: number;
  translationMode: LyricsTranslationMode;
  translationGap: number;
  posX: number; // 0 - 100 %
  posY: number; // 0 - 100 %
  textAlign: LyricsTextAlign;
  fontColor: string;
  glowColor: string;
  followThemeGlow: boolean;
  karaokeColor: string;
  followThemeKaraoke: boolean;
  position: LyricsPosition;
  triggerBand: LyricsTriggerBand;
  fontFamily: LyricsFontFamily;
  spatialOrbitOffset: number;
}

export interface LyricsSettings {
  style: LyricsStyleType;
  songyancai: LyricStyleConfig;
  'dynamic-bounce': LyricStyleConfig;
  'spatial-wall': LyricStyleConfig;
  'title-card': LyricStyleConfig;
  'focus-plane': LyricStyleConfig;
  'editorial-margin': LyricStyleConfig;
}

export const DEFAULT_STYLE_CONFIG: LyricStyleConfig = {
  activeFontSize: 32,
  inactiveFontSize: 18,
  maxCharsPerLine: DEFAULT_MAX_CHARS_PER_LINE,
  lineGap: DEFAULT_LYRIC_LINE_GAP,
  translationMode: 'bilingual',
  translationGap: DEFAULT_LYRIC_TRANSLATION_GAP,
  posX: 50,
  posY: 22,
  textAlign: 'center',
  fontColor: '#ffffff',
  glowColor: '#00ffff',
  followThemeGlow: true,
  karaokeColor: '#00ffff',
  followThemeKaraoke: true,
  position: 'center',
  triggerBand: 'subBass',
  fontFamily: 'serif',
  spatialOrbitOffset: DEFAULT_SPATIAL_ORBIT_OFFSET,
};

export const DEFAULT_LYRICS_SETTINGS: LyricsSettings = {
  style: 'spatial-wall',
  songyancai: {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 43,
    inactiveFontSize: 15,
    karaokeColor: '#f21818',
  },
  'dynamic-bounce': {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 64,
    inactiveFontSize: 16,
    maxCharsPerLine: 48,
    glowColor: '#ffffff',
    followThemeGlow: false,
    karaokeColor: '#969292',
    fontFamily: 'sans-serif',
  },
  'spatial-wall': {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 30,
    inactiveFontSize: 28,
    maxCharsPerLine: 27,
    position: 'center-left',
    fontFamily: 'sans-serif',
    spatialOrbitOffset: -38,
  },
  'title-card': {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 26,
    inactiveFontSize: 16,
    maxCharsPerLine: 32,
    lineGap: 18,
    translationMode: 'bilingual',
    translationGap: 4,
    position: 'top-left',
    posX: 8,
    posY: 16,
    textAlign: 'left',
    fontFamily: 'serif',
  },
  'focus-plane': {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 24,
    inactiveFontSize: 20,
    maxCharsPerLine: 48,
    lineGap: 9,
    translationMode: 'translation',
    translationGap: -8,
    posX: 50,
    posY: 17,
    textAlign: 'center',
    fontColor: '#ffffff',
    glowColor: '#00ffff',
    followThemeGlow: true,
    karaokeColor: '#00ffff',
    followThemeKaraoke: true,
    position: 'top-center',
    triggerBand: 'subBass',
    fontFamily: 'serif',
    spatialOrbitOffset: 0,
  },
  'editorial-margin': {
    ...DEFAULT_STYLE_CONFIG,
    activeFontSize: 24,
    inactiveFontSize: 16,
    maxCharsPerLine: 48,
    lineGap: 9,
    translationMode: 'bilingual',
    translationGap: -1,
    position: 'top-left',
    posX: 9,
    posY: 18,
    textAlign: 'left',
    fontFamily: 'serif',
  },
};

const STORAGE_KEY = 'sonic_topography_lyrics_settings';

function normalizeStyleConfig(value: any, fallback: LyricStyleConfig = DEFAULT_STYLE_CONFIG): LyricStyleConfig {
  return {
    activeFontSize: Number.isFinite(Number(value?.activeFontSize)) ? Number(value.activeFontSize) : fallback.activeFontSize,
    inactiveFontSize: Number.isFinite(Number(value?.inactiveFontSize)) ? Number(value.inactiveFontSize) : fallback.inactiveFontSize,
    maxCharsPerLine: clampMaxCharsPerLine(
      value?.maxCharsPerLine,
      MAX_CHARS_PER_LINE_MIN,
      MAX_CHARS_PER_LINE_MAX,
      fallback.maxCharsPerLine,
    ),
    lineGap: Math.max(
      LYRIC_LINE_GAP_MIN,
      Math.min(
        LYRIC_LINE_GAP_MAX,
        Number.isFinite(Number(value?.lineGap)) ? Math.round(Number(value.lineGap)) : fallback.lineGap,
      ),
    ),
    translationMode:
      value?.translationMode === 'bilingual' ||
      value?.translationMode === 'original' ||
      value?.translationMode === 'translation'
        ? value.translationMode
        : fallback.translationMode,
    translationGap: Math.max(
      LYRIC_TRANSLATION_GAP_MIN,
      Math.min(
        LYRIC_TRANSLATION_GAP_MAX,
        Number.isFinite(Number(value?.translationGap)) ? Math.round(Number(value.translationGap)) : fallback.translationGap,
      ),
    ),
    posX: Math.max(0, Math.min(100, Number.isFinite(Number(value?.posX)) ? Number(value.posX) : fallback.posX)),
    posY: Math.max(0, Math.min(100, Number.isFinite(Number(value?.posY)) ? Number(value.posY) : fallback.posY)),
    textAlign:
      value?.textAlign === 'left' || value?.textAlign === 'center' || value?.textAlign === 'right'
        ? value.textAlign
        : fallback.textAlign,
    fontColor: value?.fontColor ?? fallback.fontColor,
    glowColor: value?.glowColor ?? fallback.glowColor,
    followThemeGlow: value?.followThemeGlow ?? fallback.followThemeGlow,
    karaokeColor: value?.karaokeColor ?? fallback.karaokeColor,
    followThemeKaraoke: value?.followThemeKaraoke ?? fallback.followThemeKaraoke,
    position: value?.position ?? fallback.position,
    triggerBand: value?.triggerBand ?? fallback.triggerBand,
    fontFamily: value?.fontFamily ?? fallback.fontFamily,
    spatialOrbitOffset: Math.max(
      SPATIAL_ORBIT_OFFSET_MIN,
      Math.min(
        SPATIAL_ORBIT_OFFSET_MAX,
        Number.isFinite(Number(value?.spatialOrbitOffset))
          ? Number(value.spatialOrbitOffset)
          : fallback.spatialOrbitOffset
      )
    ),
  };
}

export function normalizeLyricsSettings(value: any): LyricsSettings {
  const parsed = value || {};
  if (parsed.activeFontSize !== undefined) {
    const oldConfig = normalizeStyleConfig(parsed);
    return {
      style: (parsed.style as LyricsStyleType) ?? 'songyancai',
      songyancai: { ...oldConfig },
      'dynamic-bounce': { ...oldConfig },
      'spatial-wall': { ...oldConfig },
      'title-card': { ...DEFAULT_LYRICS_SETTINGS['title-card'] },
      'focus-plane': { ...DEFAULT_LYRICS_SETTINGS['focus-plane'] },
      'editorial-margin': { ...DEFAULT_LYRICS_SETTINGS['editorial-margin'] },
    };
  }

  return {
    style: (parsed.style as LyricsStyleType) ?? DEFAULT_LYRICS_SETTINGS.style,
    songyancai: normalizeStyleConfig(parsed.songyancai, DEFAULT_LYRICS_SETTINGS.songyancai),
    'dynamic-bounce': normalizeStyleConfig(parsed['dynamic-bounce'], DEFAULT_LYRICS_SETTINGS['dynamic-bounce']),
    'spatial-wall': normalizeStyleConfig(parsed['spatial-wall'], DEFAULT_LYRICS_SETTINGS['spatial-wall']),
    'title-card': normalizeStyleConfig(parsed['title-card'], DEFAULT_LYRICS_SETTINGS['title-card']),
    'focus-plane': normalizeStyleConfig(parsed['focus-plane'], DEFAULT_LYRICS_SETTINGS['focus-plane']),
    'editorial-margin': normalizeStyleConfig(parsed['editorial-margin'], DEFAULT_LYRICS_SETTINGS['editorial-margin']),
  };
}

export function readLyricsSettingsStorage(): LyricsSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return normalizeLyricsSettings(parsed);
    }
  } catch (e) {
    console.error('Failed to read lyrics settings from storage', e);
  }
  return normalizeLyricsSettings(DEFAULT_LYRICS_SETTINGS);
}

export function writeLyricsSettingsStorage(settings: LyricsSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to write lyrics settings to storage', e);
  }
}
