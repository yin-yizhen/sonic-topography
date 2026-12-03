import React, { useState } from 'react';
import { X, RotateCcw, Copy, Check } from 'lucide-react';
import {
  DEFAULT_OPTICAL_TUNER_SETTINGS,
  type OpticalTunerSettings,
} from '../../lib/opticalTunerSettings';
import {
  DEFAULT_LYRICS_SETTINGS,
  LYRIC_LINE_GAP_MAX,
  LYRIC_LINE_GAP_MIN,
  LYRIC_TRANSLATION_GAP_MAX,
  LYRIC_TRANSLATION_GAP_MIN,
  MAX_CHARS_PER_LINE_MAX,
  MAX_CHARS_PER_LINE_MIN,
  type LyricStyleConfig,
  type LyricsSettings,
  type LyricsStyleType,
} from '../../lib/lyricsSettings';
import { DEFAULT_TUNED_CAMERA_PARAMS, type CameraParams } from '../../lib/cameraParamUtils';

type TunerTab = 'dof' | 'camera' | 'lyrics';

interface OpticalTunerPanelProps {
  settings: OpticalTunerSettings;
  accentHex: string;
  lyricsSettings: LyricsSettings;
  onLyricsSettingsChange: (next: LyricsSettings) => void;
  cameraParams: CameraParams;
  onCameraParamsChange: (next: CameraParams) => void;
  onResetCamera: () => void;
  rotationSpeed: number;
  onRotationSpeedChange: (speed: number) => void;
  onChange: (next: OpticalTunerSettings) => void;
  onClose: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accentHex: string;
  onChange: (val: number) => void;
}

function SliderRow({ label, value, min, max, step = 1, unit = '', accentHex, onChange }: SliderRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px] text-white/75">
        <span>{label}</span>
        <span className="tabular-nums text-white/55 font-mono">
          {Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 cursor-pointer bg-white/15 appearance-none rounded-full"
        style={{ accentColor: accentHex }}
      />
    </div>
  );
}

export function OpticalTunerPanel({
  settings,
  accentHex,
  lyricsSettings,
  onLyricsSettingsChange,
  cameraParams,
  onCameraParamsChange,
  onResetCamera,
  rotationSpeed,
  onRotationSpeedChange,
  onChange,
  onClose,
}: OpticalTunerPanelProps) {
  const [activeTab, setActiveTab] = useState<TunerTab>('dof');
  const [copied, setCopied] = useState(false);

  const activeStyle = lyricsSettings.style;
  const activeLyricConfig: LyricStyleConfig =
    lyricsSettings[activeStyle] || DEFAULT_LYRICS_SETTINGS['title-card'];

  const patchOptical = (partial: Partial<OpticalTunerSettings>) => {
    onChange({ ...settings, ...partial });
  };

  const patchCamera = (partial: Partial<CameraParams>) => {
    onCameraParamsChange({ ...cameraParams, ...partial });
  };

  const patchLyricConfig = (partial: Partial<LyricStyleConfig>) => {
    onLyricsSettingsChange({
      ...lyricsSettings,
      [activeStyle]: {
        ...activeLyricConfig,
        ...partial,
      },
    });
  };

  const setLyricsStyle = (style: LyricsStyleType) => {
    onLyricsSettingsChange({
      ...lyricsSettings,
      style,
    });
  };

  const handleReset = () => {
    if (activeTab === 'dof') {
      onChange({ ...DEFAULT_OPTICAL_TUNER_SETTINGS });
    } else if (activeTab === 'camera') {
      onCameraParamsChange({ ...DEFAULT_TUNED_CAMERA_PARAMS });
      onRotationSpeedChange(0.15);
    } else {
      onLyricsSettingsChange({
        ...lyricsSettings,
        style: 'title-card',
        'title-card': { ...DEFAULT_LYRICS_SETTINGS['title-card'] },
        'focus-plane': { ...DEFAULT_LYRICS_SETTINGS['focus-plane'] },
        'editorial-margin': { ...DEFAULT_LYRICS_SETTINGS['editorial-margin'] },
      });
    }
  };

  const handleCopy = () => {
    try {
      const payload = {
        optical: settings,
        camera: {
          ...cameraParams,
          rotationSpeed,
        },
        lyrics: {
          style: activeStyle,
          config: activeLyricConfig,
        },
      };
      navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="optical-tuner-panel fixed bottom-24 right-4 z-[65] w-[276px] max-h-[76vh] overflow-y-auto scrollbar-none rounded-2xl border border-white/15 bg-black/72 backdrop-blur-xl shadow-2xl text-white select-none p-3.5 flex flex-col gap-3"
      style={{ pointerEvents: 'auto' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-white/90">画面微调</span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white/55">\</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title="复制当前景深与歌词参数"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title={activeTab === 'dof' ? '重置景深参数' : '重置当前歌词样式参数'}
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title="关闭 (快捷键 \)"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/8 p-0.5">
        {([
          { id: 'dof', label: '景深' },
          { id: 'camera', label: '镜头' },
          { id: 'lyrics', label: '歌词' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className="py-1.5 rounded-md text-[11px] transition-colors"
            style={{
              backgroundColor: activeTab === tab.id ? accentHex : 'transparent',
              color: activeTab === tab.id ? '#0b0e14' : 'rgba(255,255,255,0.72)',
              fontWeight: activeTab === tab.id ? 600 : 400,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'dof' ? (
        <div className="flex flex-col gap-2.5">
          {/* Master Toggle */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/80">启用移轴景深</span>
            <button
              type="button"
              onClick={() => patchOptical({ enabled: !settings.enabled })}
              className="relative h-5 w-9 rounded-full transition-colors"
              style={{ backgroundColor: settings.enabled ? accentHex : 'rgba(255,255,255,0.18)' }}
            >
              <span
                className="block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                style={{ transform: settings.enabled ? 'translateX(19px)' : 'translateX(3px)' }}
              />
            </button>
          </div>

          <SliderRow
            label="轴测透视 (FOV)"
            value={settings.fov}
            min={20}
            max={55}
            step={1}
            unit="°"
            accentHex={accentHex}
            onChange={(fov) => patchOptical({ fov, enabled: true })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          <SliderRow
            label="上方模糊强度"
            value={settings.topBlur}
            min={0}
            max={24}
            step={0.5}
            unit="px"
            accentHex={accentHex}
            onChange={(topBlur) => patchOptical({ topBlur, enabled: true })}
          />
          <SliderRow
            label="上方模糊范围"
            value={settings.topSize}
            min={0}
            max={90}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(topSize) => patchOptical({ topSize, enabled: true })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          <SliderRow
            label="下方模糊强度"
            value={settings.bottomBlur}
            min={0}
            max={24}
            step={0.5}
            unit="px"
            accentHex={accentHex}
            onChange={(bottomBlur) => patchOptical({ bottomBlur, enabled: true })}
          />
          <SliderRow
            label="下方模糊范围"
            value={settings.bottomSize}
            min={0}
            max={90}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(bottomSize) => patchOptical({ bottomSize, enabled: true })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          <SliderRow
            label="边缘过渡羽化"
            value={settings.edgeSoftness}
            min={10}
            max={100}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(edgeSoftness) => patchOptical({ edgeSoftness, enabled: true })}
          />
          <SliderRow
            label="三原色色散强度"
            value={settings.dispersion}
            min={0}
            max={100}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(dispersion) => patchOptical({ dispersion, enabled: true })}
          />
          <SliderRow
            label="色散边缘范围"
            value={settings.dispersionZone}
            min={5}
            max={85}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(dispersionZone) => patchOptical({ dispersionZone, enabled: true })}
          />
          <SliderRow
            label="四周暗角"
            value={settings.vignette}
            min={0}
            max={80}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(vignette) => patchOptical({ vignette, enabled: true })}
          />
          <SliderRow
            label="胶片颗粒"
            value={settings.grain}
            min={0}
            max={15}
            step={0.5}
            unit="%"
            accentHex={accentHex}
            onChange={(grain) => patchOptical({ grain, enabled: true })}
          />
        </div>
      ) : activeTab === 'camera' ? (
        <div className="flex flex-col gap-2.5">
          <SliderRow
            label="俯仰角 (Pitch)"
            value={cameraParams.pitch}
            min={5}
            max={82}
            step={0.5}
            unit="°"
            accentHex={accentHex}
            onChange={(pitch) => patchCamera({ pitch })}
          />
          <SliderRow
            label="水平旋转 (Yaw)"
            value={cameraParams.yaw}
            min={-180}
            max={180}
            step={0.5}
            unit="°"
            accentHex={accentHex}
            onChange={(yaw) => patchCamera({ yaw })}
          />
          <SliderRow
            label="镜头距离 (Distance)"
            value={cameraParams.distance}
            min={15}
            max={220}
            step={1}
            unit=""
            accentHex={accentHex}
            onChange={(distance) => patchCamera({ distance })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          <SliderRow
            label="画面上下偏移 (Target Y)"
            value={cameraParams.targetY}
            min={-25}
            max={25}
            step={0.5}
            unit=""
            accentHex={accentHex}
            onChange={(targetY) => patchCamera({ targetY })}
          />
          <SliderRow
            label="画面左右偏移 (Target X)"
            value={cameraParams.targetX}
            min={-40}
            max={40}
            step={0.5}
            unit=""
            accentHex={accentHex}
            onChange={(targetX) => patchCamera({ targetX })}
          />
          <SliderRow
            label="画面前后偏移 (Target Z)"
            value={cameraParams.targetZ}
            min={-40}
            max={40}
            step={0.5}
            unit=""
            accentHex={accentHex}
            onChange={(targetZ) => patchCamera({ targetZ })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          <SliderRow
            label="地形自转速度"
            value={rotationSpeed}
            min={0}
            max={1.5}
            step={0.05}
            unit=""
            accentHex={accentHex}
            onChange={onRotationSpeedChange}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Style Picker */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-white/65">歌词样式</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-white/8 p-0.5">
              {([
                { id: 'title-card', label: '片头' },
                { id: 'focus-plane', label: '景深' },
                { id: 'editorial-margin', label: '题跋' },
                { id: 'spatial-wall', label: '原3D' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLyricsStyle(opt.id)}
                  className="py-1 rounded-md text-[10px] transition-colors"
                  style={{
                    backgroundColor: activeStyle === opt.id ? accentHex : 'transparent',
                    color: activeStyle === opt.id ? '#0b0e14' : 'rgba(255,255,255,0.72)',
                    fontWeight: activeStyle === opt.id ? 600 : 400,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Free X / Y Position Coordinates & Alignment */}
          <SliderRow
            label="水平位置 (X)"
            value={activeLyricConfig.posX}
            min={0}
            max={100}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(posX) => patchLyricConfig({ posX })}
          />
          <SliderRow
            label="垂直位置 (Y)"
            value={activeLyricConfig.posY}
            min={0}
            max={100}
            step={1}
            unit="%"
            accentHex={accentHex}
            onChange={(posY) => patchLyricConfig({ posY })}
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-white/65">对齐锚点</span>
            <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
              {([
                { id: 'left', label: '左对齐' },
                { id: 'center', label: '居中' },
                { id: 'right', label: '右对齐' },
              ] as const).map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => patchLyricConfig({ textAlign: al.id })}
                  className="px-2 py-1 rounded-md text-[10px] transition-colors"
                  style={{
                    backgroundColor: activeLyricConfig.textAlign === al.id ? accentHex : 'transparent',
                    color: activeLyricConfig.textAlign === al.id ? '#0b0e14' : 'rgba(255,255,255,0.72)',
                    fontWeight: activeLyricConfig.textAlign === al.id ? 600 : 400,
                  }}
                >
                  {al.label}
                </button>
              ))}
            </div>
          </div>

          {/* Font Family */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-white/65">字体风格</span>
            <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
              {([
                { id: 'sans-serif', label: '无衬线' },
                { id: 'serif', label: '衬线体' },
              ] as const).map((font) => (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => patchLyricConfig({ fontFamily: font.id })}
                  className="px-2.5 py-1 rounded-md text-[10px] transition-colors"
                  style={{
                    backgroundColor: activeLyricConfig.fontFamily === font.id ? accentHex : 'transparent',
                    color: activeLyricConfig.fontFamily === font.id ? '#0b0e14' : 'rgba(255,255,255,0.72)',
                    fontWeight: activeLyricConfig.fontFamily === font.id ? 600 : 400,
                  }}
                >
                  {font.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px bg-white/10 my-0.5" />

          {/* Sizes & Line Length */}
          <SliderRow
            label="主歌词字号"
            value={activeLyricConfig.activeFontSize}
            min={14}
            max={64}
            step={1}
            unit="px"
            accentHex={accentHex}
            onChange={(activeFontSize) => patchLyricConfig({ activeFontSize })}
          />
          <SliderRow
            label="副歌词字号"
            value={activeLyricConfig.inactiveFontSize}
            min={10}
            max={40}
            step={1}
            unit="px"
            accentHex={accentHex}
            onChange={(inactiveFontSize) => patchLyricConfig({ inactiveFontSize })}
          />
          <SliderRow
            label="单行长度（字数）"
            value={activeLyricConfig.maxCharsPerLine}
            min={MAX_CHARS_PER_LINE_MIN}
            max={MAX_CHARS_PER_LINE_MAX}
            step={1}
            unit="字"
            accentHex={accentHex}
            onChange={(maxCharsPerLine) => patchLyricConfig({ maxCharsPerLine })}
          />
          <SliderRow
            label="上下句间距"
            value={activeLyricConfig.lineGap}
            min={LYRIC_LINE_GAP_MIN}
            max={LYRIC_LINE_GAP_MAX}
            step={1}
            unit="px"
            accentHex={accentHex}
            onChange={(lineGap) => patchLyricConfig({ lineGap })}
          />

          <div className="h-px bg-white/10 my-0.5" />

          {/* Translation Display Mode */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-white/65">翻译显示</span>
            <div className="flex items-center gap-1 rounded-lg bg-white/8 p-0.5">
              {([
                { id: 'bilingual', label: '双语' },
                { id: 'original', label: '原文' },
                { id: 'translation', label: '翻译' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patchLyricConfig({ translationMode: opt.id })}
                  className="px-2 py-1 rounded-md text-[10px] transition-colors"
                  style={{
                    backgroundColor: activeLyricConfig.translationMode === opt.id ? accentHex : 'transparent',
                    color: activeLyricConfig.translationMode === opt.id ? '#0b0e14' : 'rgba(255,255,255,0.72)',
                    fontWeight: activeLyricConfig.translationMode === opt.id ? 600 : 400,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {activeLyricConfig.translationMode === 'bilingual' && (
            <SliderRow
              label="原文与翻译间距"
              value={activeLyricConfig.translationGap}
              min={LYRIC_TRANSLATION_GAP_MIN}
              max={LYRIC_TRANSLATION_GAP_MAX}
              step={1}
              unit="px"
              accentHex={accentHex}
              onChange={(translationGap) => patchLyricConfig({ translationGap })}
            />
          )}
        </div>
      )}
    </div>
  );
}
