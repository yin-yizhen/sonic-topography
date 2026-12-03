export interface OpticalTunerSettings {
  enabled: boolean;
  fov: number;            // 20 - 55 (45 = original default, lower = more isometric)
  topBlur: number;        // 0 - 24 px
  topSize: number;        // 0 - 90 % of screen height
  bottomBlur: number;     // 0 - 24 px
  bottomSize: number;     // 0 - 90 % of screen height
  edgeSoftness: number;   // 10 - 100 % transition feathering
  dispersion: number;     // 0 - 100 % RGB prism dispersion intensity
  dispersionZone: number; // 5 - 85 % outer edge reach (smaller = strictly far edges, never dizzy)
  vignette: number;       // 0 - 80 % corner darkening
  grain: number;          // 0 - 15 % film grain opacity
}

export const OPTICAL_TUNER_STORAGE_KEY = 'sonic-topography-optical-tuner-v1';

export const DEFAULT_OPTICAL_TUNER_SETTINGS: OpticalTunerSettings = {
  enabled: true,
  fov: 55,
  topBlur: 24,
  topSize: 50,
  bottomBlur: 24,
  bottomSize: 66,
  edgeSoftness: 34,
  dispersion: 55,
  dispersionZone: 85,
  vignette: 22,
  grain: 0,
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeOpticalTunerSettings(
  value: Partial<OpticalTunerSettings> | null | undefined,
): OpticalTunerSettings {
  return {
    enabled: value?.enabled === undefined ? DEFAULT_OPTICAL_TUNER_SETTINGS.enabled : Boolean(value.enabled),
    fov: clamp(value?.fov, 20, 55, DEFAULT_OPTICAL_TUNER_SETTINGS.fov),
    topBlur: clamp(value?.topBlur, 0, 24, DEFAULT_OPTICAL_TUNER_SETTINGS.topBlur),
    topSize: clamp(value?.topSize, 0, 90, DEFAULT_OPTICAL_TUNER_SETTINGS.topSize),
    bottomBlur: clamp(value?.bottomBlur, 0, 24, DEFAULT_OPTICAL_TUNER_SETTINGS.bottomBlur),
    bottomSize: clamp(value?.bottomSize, 0, 90, DEFAULT_OPTICAL_TUNER_SETTINGS.bottomSize),
    edgeSoftness: clamp(value?.edgeSoftness, 10, 100, DEFAULT_OPTICAL_TUNER_SETTINGS.edgeSoftness),
    dispersion: clamp(value?.dispersion, 0, 100, DEFAULT_OPTICAL_TUNER_SETTINGS.dispersion),
    dispersionZone: clamp(value?.dispersionZone, 5, 85, DEFAULT_OPTICAL_TUNER_SETTINGS.dispersionZone),
    vignette: clamp(value?.vignette, 0, 80, DEFAULT_OPTICAL_TUNER_SETTINGS.vignette),
    grain: clamp(value?.grain, 0, 15, DEFAULT_OPTICAL_TUNER_SETTINGS.grain),
  };
}

export function readOpticalTunerStorage(): OpticalTunerSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_OPTICAL_TUNER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(OPTICAL_TUNER_STORAGE_KEY);
    return normalizeOpticalTunerSettings(raw ? JSON.parse(raw) : undefined);
  } catch {
    return { ...DEFAULT_OPTICAL_TUNER_SETTINGS };
  }
}

export function writeOpticalTunerStorage(settings: OpticalTunerSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      OPTICAL_TUNER_STORAGE_KEY,
      JSON.stringify(normalizeOpticalTunerSettings(settings)),
    );
  } catch {
    // ignore storage quota errors
  }
}
