import { Canvas } from '@react-three/fiber';
import { UI } from './components/UI/UI';
import { MapScene } from './components/AudioVisualizer/MapScene';
import { AudioDebugger } from './components/AudioDebugger/AudioDebugger';
import { useEffect, useState } from 'react';
import { readGroundEqSettingsStorage, writeGroundEqSettingsStorage, type StoredGroundEqSettings } from './lib/groundEqSettings';
import {
  CAMERA_STATE_STORAGE_KEY,
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_STATE,
  GLOBAL_SCENE_SETTINGS_STORAGE_KEY,
  normalizeCameraState,
  readGlobalSceneSettingsStorage,
  type CameraState,
  type GlobalSceneSettings,
} from './lib/sceneDefaults';
import {
  DEFAULT_TUNED_CAMERA_PARAMS,
  cameraParamsToState,
  cameraStateToParams,
  type CameraParams,
} from './lib/cameraParamUtils';
import {
  BUILT_IN_THEME_IDS,
  CUSTOM_THEME_ID,
  createCustomThemeColors,
  readActiveCustomThemeStorage,
  readActiveThemeStorage,
  readCustomThemeStorage,
  readThemeRotationStorage,
  themes,
  writeActiveCustomThemeStorage,
  writeActiveThemeStorage,
  writeCustomThemeStorage,
  writeThemeRotationStorage,
  type CustomThemeSettings,
  type ThemeRotationSettings,
} from './lib/themes';
import {
  DEFAULT_LYRICS_SETTINGS,
  writeLyricsSettingsStorage,
  type LyricsSettings,
} from './lib/lyricsSettings';
import {
  DEFAULT_OPTICAL_TUNER_SETTINGS,
  writeOpticalTunerStorage,
  type OpticalTunerSettings,
} from './lib/opticalTunerSettings';
import { OpticalTunerPanel } from './components/UI/OpticalTunerPanel';

function readInitialCustomThemeState() {
  const presets = readCustomThemeStorage();
  return {
    presets,
    activeId: readActiveCustomThemeStorage(presets),
  };
}

export default function App() {
  const [theme, setTheme] = useState(readActiveThemeStorage);
  const [groundEqSettings, setGroundEqSettings] = useState<StoredGroundEqSettings>(readGroundEqSettingsStorage);
  const [customThemeState, setCustomThemeState] = useState(readInitialCustomThemeState);
  const customThemes = customThemeState.presets;
  const activeCustomThemeId = customThemeState.activeId;
  const activeCustomTheme = customThemes.find((preset) => preset.id === activeCustomThemeId) || customThemes[0];
  const availableRotationThemeIds = [...BUILT_IN_THEME_IDS, ...customThemes.map((preset) => preset.id)];
  const [themeRotation, setThemeRotation] = useState<ThemeRotationSettings>(() => readThemeRotationStorage(availableRotationThemeIds));
  const [lyricsSettings, setLyricsSettings] = useState<LyricsSettings>(() => ({
    ...DEFAULT_LYRICS_SETTINGS,
    style: 'focus-plane',
    'focus-plane': { ...DEFAULT_LYRICS_SETTINGS['focus-plane'] },
  }));
  const [showDebugger, setShowDebugger] = useState(false);
  const [currentLyricsText, setCurrentLyricsText] = useState('');
  const [lyricsVisible, setLyricsVisible] = useState(true);
  const [coverVisible, setCoverVisible] = useState(true);
  const [globalSceneSettings, setGlobalSceneSettings] = useState<GlobalSceneSettings>(() => ({
    ...readGlobalSceneSettingsStorage(),
    rotationSpeed: 0.15,
  }));

  // Track current song to pass cover to 3D scene
  const [currentSong, setCurrentSong] = useState<any | null>(null);
  const [opticalTuner, setOpticalTuner] = useState<OpticalTunerSettings>(() => ({
    ...DEFAULT_OPTICAL_TUNER_SETTINGS,
  }));
  const [showOpticalTuner, setShowOpticalTuner] = useState(false);

  const updateOpticalTuner = (next: OpticalTunerSettings) => {
    setOpticalTuner(next);
    writeOpticalTunerStorage(next);
  };

  // Derive a 0-100 summary value for the compact bottom bar slider
  const quickTiltShiftDepth = opticalTuner.enabled
    ? Math.round(Math.max(0, Math.min(100, ((45 - opticalTuner.fov) / 21) * 100)))
    : 0;

  const handleQuickTiltShiftChange = (value: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    if (clamped === 0) {
      updateOpticalTuner({ ...opticalTuner, enabled: false, fov: 45 });
    } else {
      const ratio = clamped / 100;
      updateOpticalTuner({
        ...opticalTuner,
        enabled: true,
        fov: Math.round(45 - ratio * 21),
        topBlur: Number((ratio * 14).toFixed(1)),
        bottomBlur: Number((ratio * 15).toFixed(1)),
      });
    }
  };

  const [isPerspectiveEditMode, setIsPerspectiveEditMode] = useState(false);
  const [resetCameraTrigger, setResetCameraTrigger] = useState(0);
  const [cameraParams, setCameraParams] = useState<CameraParams>(() => ({
    ...DEFAULT_TUNED_CAMERA_PARAMS,
  }));
  const [externalCameraState, setExternalCameraState] = useState<CameraState | null>(() =>
    cameraParamsToState(DEFAULT_TUNED_CAMERA_PARAMS),
  );
  const [externalCameraVersion, setExternalCameraVersion] = useState(1);

  const handleCameraParamsChange = (next: CameraParams) => {
    setCameraParams(next);
    setExternalCameraState(cameraParamsToState(next));
    setExternalCameraVersion((v) => v + 1);
  };

  const handleCameraStateSync = (state: CameraState) => {
    setCameraParams(cameraStateToParams(state));
  };

  useEffect(() => {
    localStorage.setItem(GLOBAL_SCENE_SETTINGS_STORAGE_KEY, JSON.stringify(globalSceneSettings));
  }, [globalSceneSettings]);

  const updateGlobalSceneSettings = (patch: { rotationSpeed?: number }) => {
    setGlobalSceneSettings(prev => ({ ...prev, ...patch }));
  };

  const [activeTab, setActiveTab] = useState<'themes' | 'audio'>('themes');
  const resolvedTheme = theme === CUSTOM_THEME_ID ? createCustomThemeColors(activeCustomTheme) : (themes[theme] || themes['ink-wash']);
  const sceneRotationSpeed = globalSceneSettings.rotationSpeed;

  const updateTheme = (themeId: string) => {
    setTheme(themeId);
    writeActiveThemeStorage(themeId);
  };

  const activateThemeId = (themeId: string) => {
    if (BUILT_IN_THEME_IDS.includes(themeId)) {
      updateTheme(themeId);
      return;
    }

    if (customThemes.some((preset) => preset.id === themeId)) {
      updateCustomThemes(customThemes, themeId);
      updateTheme(CUSTOM_THEME_ID);
    }
  };

  const updateCustomThemes = (settings: CustomThemeSettings[], activeId = activeCustomThemeId) => {
    setCustomThemeState({ presets: settings, activeId });
    writeCustomThemeStorage(settings);
    writeActiveCustomThemeStorage(activeId);
  };

  const updateThemeRotation = (settings: ThemeRotationSettings) => {
    setThemeRotation(settings);
    writeThemeRotationStorage(settings, availableRotationThemeIds);
  };

  const updateGroundEqSettings = (settings: StoredGroundEqSettings) => {
    setGroundEqSettings(settings);
    writeGroundEqSettingsStorage(settings);
  };

  useEffect(() => {
    const normalized = readThemeRotationStorage(availableRotationThemeIds);
    setThemeRotation((current) => {
      const nextThemeIds = current.themeIds.filter((id) => availableRotationThemeIds.includes(id));
      const next = { ...current, themeIds: nextThemeIds.length ? nextThemeIds : normalized.themeIds };
      writeThemeRotationStorage(next, availableRotationThemeIds);
      return next;
    });
  }, [customThemes.length]);

  useEffect(() => {
    if (!themeRotation.enabled || themeRotation.themeIds.length < 2) return;

    const timer = window.setInterval(() => {
      const currentThemeId = theme === CUSTOM_THEME_ID ? activeCustomThemeId : theme;
      const currentIndex = themeRotation.themeIds.indexOf(currentThemeId);
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % themeRotation.themeIds.length : 0;
      activateThemeId(themeRotation.themeIds[nextIndex]);
    }, themeRotation.intervalSeconds * 1000);

    return () => window.clearInterval(timer);
  }, [themeRotation, theme, activeCustomThemeId, customThemes]);

  const updateLyricsSettings = (newSettings: LyricsSettings) => {
    setLyricsSettings(newSettings);
    writeLyricsSettingsStorage(newSettings);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      if (e.key === '`' || e.key === '~') {
        setShowDebugger((prev) => !prev);
      } else if (e.key === '\\' || e.key === '、' || e.code === 'Backslash') {
        e.preventDefault();
        setShowOpticalTuner((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Convert THREE.Color to css strings
  const backdropColor = `#${resolvedTheme.uFogColor.getHexString()}`;
  const accentHex = `#${resolvedTheme.uRippleColor.getHexString()}`;
  const activeCameraFov = opticalTuner.enabled ? opticalTuner.fov : 45;
  const softFactor = opticalTuner.edgeSoftness / 100;
  const topFeatherStart = (opticalTuner.topSize * (1 - softFactor)).toFixed(1);
  const topDeepEnd = (opticalTuner.topSize * 0.68).toFixed(1);
  const topDeepStart = (opticalTuner.topSize * 0.68 * (1 - softFactor) * 0.6).toFixed(1);
  const bottomFeatherStart = (opticalTuner.bottomSize * (1 - softFactor)).toFixed(1);
  const bottomDeepEnd = (opticalTuner.bottomSize * 0.68).toFixed(1);
  const bottomDeepStart = (opticalTuner.bottomSize * 0.68 * (1 - softFactor) * 0.6).toFixed(1);

  return (
    <div className="relative min-h-[100dvh] w-screen overflow-hidden text-[#94a3b8] font-sans selection:bg-blue-500/30 transition-colors duration-1000" style={{ backgroundColor: backdropColor }}>
      <UI
        theme={theme}
        resolvedTheme={resolvedTheme}
        customThemes={customThemes}
        activeCustomThemeId={activeCustomThemeId}
        themeRotation={themeRotation}
        groundEqSettings={groundEqSettings}
        onThemeChange={updateTheme}
        onCustomThemesChange={updateCustomThemes}
        onThemeRotationChange={updateThemeRotation}
        onGroundEqSettingsChange={updateGroundEqSettings}
        lyricsSettings={lyricsSettings}
        onLyricsSettingsChange={updateLyricsSettings}
        globalSceneSettings={globalSceneSettings}
        onGlobalSceneSettingsChange={updateGlobalSceneSettings}
        onCurrentSongChange={setCurrentSong}
        onCurrentLyricsChange={setCurrentLyricsText}
        onLyricsVisibilityChange={setLyricsVisible}
        onCoverVisibilityChange={setCoverVisible}
        isPerspectiveEditMode={isPerspectiveEditMode}
        onPerspectiveEditModeChange={setIsPerspectiveEditMode}
        onResetCamera={() => setResetCameraTrigger(prev => prev + 1)}
        tiltShiftDepth={quickTiltShiftDepth}
        onTiltShiftDepthChange={handleQuickTiltShiftChange}
        onToggleOpticalTuner={() => setShowOpticalTuner((prev) => !prev)}
        opticalTunerActive={opticalTuner.enabled || showOpticalTuner}
      />
      <div className="absolute inset-0 z-0">
        <Canvas camera={{ position: DEFAULT_CAMERA_POSITION, fov: 45 }}>
          <MapScene 
            themeColors={resolvedTheme} 
            groundEqSettings={groundEqSettings} 
            rotationSpeed={sceneRotationSpeed} 
            coverUrl={coverVisible ? (currentSong?.cover || currentSong?.picUrl || '') : ''}
            lyricsText={currentLyricsText || null}
            lyricsSettings={lyricsSettings}
            lyricsVisible={lyricsVisible}
            isPerspectiveEditMode={isPerspectiveEditMode}
            resetCameraTrigger={resetCameraTrigger}
            cameraFov={activeCameraFov}
            opticalDispersion={opticalTuner.enabled ? opticalTuner.dispersion / 100 : 0}
            opticalDispersionZone={opticalTuner.dispersionZone / 100}
            opticalTopZone={opticalTuner.enabled ? opticalTuner.topSize / 100 : 0}
            opticalBottomZone={opticalTuner.enabled ? opticalTuner.bottomSize / 100 : 0}
            externalCameraState={externalCameraState}
            externalCameraVersion={externalCameraVersion}
            onCameraStateSync={handleCameraStateSync}
          />
        </Canvas>
        {opticalTuner.enabled && (
          <>
            {/* Layer 1 (z-1): Pure 1D Tilt-Shift Blur ONLY — isolated from blend modes so Chromium never drops backdrop-filter */}
            <div className="pointer-events-none absolute inset-0 z-[1]" aria-hidden="true">
              {opticalTuner.topBlur > 0 && opticalTuner.topSize > 0 && (
                <>
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: `blur(${(opticalTuner.topBlur * 0.45).toFixed(2)}px)`,
                      WebkitBackdropFilter: `blur(${(opticalTuner.topBlur * 0.45).toFixed(2)}px)`,
                      maskImage: `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.8) ${topFeatherStart}%, rgba(0,0,0,0) ${opticalTuner.topSize}%)`,
                      WebkitMaskImage: `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.8) ${topFeatherStart}%, rgba(0,0,0,0) ${opticalTuner.topSize}%)`,
                    }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: `blur(${opticalTuner.topBlur.toFixed(2)}px)`,
                      WebkitBackdropFilter: `blur(${opticalTuner.topBlur.toFixed(2)}px)`,
                      maskImage: `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) ${topDeepStart}%, rgba(0,0,0,0) ${topDeepEnd}%)`,
                      WebkitMaskImage: `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) ${topDeepStart}%, rgba(0,0,0,0) ${topDeepEnd}%)`,
                    }}
                  />
                </>
              )}
              {opticalTuner.bottomBlur > 0 && opticalTuner.bottomSize > 0 && (
                <>
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: `blur(${(opticalTuner.bottomBlur * 0.45).toFixed(2)}px)`,
                      WebkitBackdropFilter: `blur(${(opticalTuner.bottomBlur * 0.45).toFixed(2)}px)`,
                      maskImage: `linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.8) ${bottomFeatherStart}%, rgba(0,0,0,0) ${opticalTuner.bottomSize}%)`,
                      WebkitMaskImage: `linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.8) ${bottomFeatherStart}%, rgba(0,0,0,0) ${opticalTuner.bottomSize}%)`,
                    }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      backdropFilter: `blur(${opticalTuner.bottomBlur.toFixed(2)}px)`,
                      WebkitBackdropFilter: `blur(${opticalTuner.bottomBlur.toFixed(2)}px)`,
                      maskImage: `linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) ${bottomDeepStart}%, rgba(0,0,0,0) ${bottomDeepEnd}%)`,
                      WebkitMaskImage: `linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) ${bottomDeepStart}%, rgba(0,0,0,0) ${bottomDeepEnd}%)`,
                    }}
                  />
                </>
              )}
            </div>

            {/* Layer 2 (z-2): Pure non-backdrop optical finishes (Vignette, Film Grain) */}
            <div className="pointer-events-none absolute inset-0 z-[2]" aria-hidden="true">
              {opticalTuner.vignette > 0 && (
                <div
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(ellipse 75% 68% at 50% 48%, transparent 45%, rgba(0, 0, 0, ${(opticalTuner.vignette / 100).toFixed(2)}) 100%)`,
                  }}
                />
              )}
              {opticalTuner.grain > 0 && (
                <div
                  className="absolute inset-0"
                  style={{
                    opacity: Number((opticalTuner.grain / 100).toFixed(3)),
                    backgroundRepeat: 'repeat',
                    backgroundSize: '160px 160px',
                    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`,
                  }}
                />
              )}
            </div>
          </>
        )}
      </div>
      {showOpticalTuner && (
        <OpticalTunerPanel
          settings={opticalTuner}
          accentHex={accentHex}
          lyricsSettings={lyricsSettings}
          onLyricsSettingsChange={updateLyricsSettings}
          cameraParams={cameraParams}
          onCameraParamsChange={handleCameraParamsChange}
          onResetCamera={() => setResetCameraTrigger((prev) => prev + 1)}
          rotationSpeed={sceneRotationSpeed}
          onRotationSpeedChange={(rotationSpeed) => updateGlobalSceneSettings({ rotationSpeed })}
          onChange={updateOpticalTuner}
          onClose={() => setShowOpticalTuner(false)}
        />
      )}
      {showDebugger && <AudioDebugger onClose={() => setShowDebugger(false)} />}
    </div>
  );
}
