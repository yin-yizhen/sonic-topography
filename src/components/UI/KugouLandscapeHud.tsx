import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Moon, Pause, Play, RotateCcw, SkipBack, SkipForward, Sun } from 'lucide-react';
import type { DayNightMode } from '../../lib/albumColorTheme';

export interface KugouLandscapeHudProps {
  visible: boolean;
  onDismiss: () => void;
  onActivity: () => void;
  isLightSurface: boolean;
  accentHex: string;
  // Track & Playback
  title: string;
  artist?: string;
  coverUrl?: string;
  isPlaying: boolean;
  hasTrack: boolean;
  canSkip: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  // Day / Night + Album Adaptive Theme & Camera
  dayNightMode: DayNightMode;
  onDayNightModeChange: (mode: DayNightMode) => void;
  albumPreviewHex?: string | null;
  isCameraModified: boolean;
  onResetCamera: () => void;
}

export function KugouLandscapeHud({
  visible,
  onDismiss,
  onActivity,
  isLightSurface,
  accentHex,
  title,
  artist,
  coverUrl,
  isPlaying,
  hasTrack,
  canSkip,
  currentTime,
  duration,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  dayNightMode,
  onDayNightModeChange,
  albumPreviewHex,
  isCameraModified,
  onResetCamera,
}: KugouLandscapeHudProps) {
  const [likedTracks, setLikedTracks] = useState<Record<string, boolean>>({});
  const [isScrubbing, setIsScrubbing] = useState(false);
  const progressRef = useRef<HTMLDivElement | null>(null);

  const trackKey = `${title}::${artist || ''}`;
  const isLiked = !!likedTracks[trackKey];

  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  const seekFromClientX = useCallback(
    (clientX: number) => {
      if (!progressRef.current || duration <= 0) return;
      const rect = progressRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      onSeek(ratio * duration);
    },
    [duration, onSeek],
  );

  useEffect(() => {
    if (!isScrubbing) return;
    const handleMove = (e: PointerEvent) => {
      onActivity();
      seekFromClientX(e.clientX);
    };
    const handleUp = () => {
      setIsScrubbing(false);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isScrubbing, onActivity, seekFromClientX]);

  // Adaptive foreground palette for light (e.g. minimal-monochrome) vs dark themes
  const fgPrimary = isLightSurface ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)';
  const fgSecondary = isLightSurface ? 'rgba(15, 23, 42, 0.62)' : 'rgba(255, 255, 255, 0.68)';
  const trackBg = isLightSurface ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.22)';
  const trackFill = isLightSurface ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.92)';
  const topScrim = isLightSurface
    ? 'linear-gradient(to bottom, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 100%)'
    : 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 100%)';
  const bottomScrim = isLightSurface
    ? 'linear-gradient(to top, rgba(255,255,255,0.56) 0%, rgba(255,255,255,0.18) 55%, rgba(255,255,255,0) 100%)'
    : 'linear-gradient(to top, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.16) 55%, rgba(0,0,0,0) 100%)';
  const iconButtonBg = isLightSurface ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.1)';
  const iconButtonBorder = isLightSurface ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.14)';

  const displayLabel = hasTrack
    ? artist
      ? `${title} - ${artist}`
      : title
    : 'Sonic Topography';

  const handleExitClick = () => {
    onActivity();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onDismiss();
  };

  return (
    <div
      className="kugou-landscape-hud fixed inset-0 z-50 select-none transition-opacity duration-300 ease-out"
      style={{
        // Proportional unit: 1u = min(1vh, 0.5625vw), matching a landscape phone magnified to viewport
        ['--ku' as string]: 'min(1vh, 0.5625vw)',
        opacity: visible ? 1 : 0,
        pointerEvents: 'none',
        color: fgPrimary,
      }}
      aria-hidden={!visible}
    >
      {/* Subtle Top Scrim */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0"
        style={{
          height: 'calc(var(--ku) * 24)',
          background: topScrim,
        }}
      />

      {/* Subtle Bottom Scrim */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0"
        style={{
          height: 'calc(var(--ku) * 32)',
          background: bottomScrim,
        }}
      />

      {/* Top-Left Minimal Control Row: Exit + Reset View + Day/Night Toggle */}
      <div
        className="kugou-hud-interactive absolute flex items-center"
        style={{
          top: 'calc(var(--ku) * 4.8)',
          left: 'calc(var(--ku) * 5.2)',
          gap: 'calc(var(--ku) * 2.8)',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        {/* 1. Exit Landscape (Kugou-style rotate-out icon) */}
        <button
          type="button"
          onClick={handleExitClick}
          title="退出横屏"
          aria-label="退出横屏"
          className="flex items-center justify-center rounded-full backdrop-blur-md transition-transform duration-150 active:scale-90 cursor-pointer"
          style={{
            width: 'calc(var(--ku) * 8.4)',
            height: 'calc(var(--ku) * 8.4)',
            backgroundColor: iconButtonBg,
            border: `1px solid ${iconButtonBorder}`,
            color: fgPrimary,
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ width: 'calc(var(--ku) * 4.6)', height: 'calc(var(--ku) * 4.6)' }}
          >
            <rect x="3.5" y="7" width="11.5" height="13.5" rx="2" />
            <path d="M16.5 4.5h2a2 2 0 0 1 2 2v2" />
            <path d="M20.5 8.5l-2-1.8" />
            <path d="M20.5 8.5l1.6-2.1" />
          </svg>
        </button>

        {/* 2. Reset Camera View (linked to drag/zoom gestures) */}
        <button
          type="button"
          onClick={() => {
            onActivity();
            onResetCamera();
          }}
          title="视角复位"
          aria-label="视角复位"
          className="relative flex items-center justify-center rounded-full backdrop-blur-md transition-all duration-150 active:scale-90 cursor-pointer"
          style={{
            width: 'calc(var(--ku) * 8.4)',
            height: 'calc(var(--ku) * 8.4)',
            backgroundColor: isCameraModified
              ? isLightSurface
                ? 'rgba(15, 23, 42, 0.14)'
                : 'rgba(255, 255, 255, 0.22)'
              : iconButtonBg,
            border: `1px solid ${isCameraModified ? fgSecondary : iconButtonBorder}`,
            color: fgPrimary,
            opacity: isCameraModified ? 1 : 0.72,
          }}
        >
          <RotateCcw
            style={{
              width: 'calc(var(--ku) * 4.2)',
              height: 'calc(var(--ku) * 4.2)',
            }}
            strokeWidth={1.9}
          />
          {isCameraModified && (
            <span
              className="absolute rounded-full"
              style={{
                top: 'calc(var(--ku) * 1.1)',
                right: 'calc(var(--ku) * 1.1)',
                width: 'calc(var(--ku) * 1.4)',
                height: 'calc(var(--ku) * 1.4)',
                backgroundColor: accentHex,
              }}
            />
          )}
        </button>

        {/* 3. Day / Night Single Circular Toggle */}
        <button
          type="button"
          onClick={() => {
            onActivity();
            onDayNightModeChange(dayNightMode === 'day' ? 'night' : 'day');
          }}
          title={dayNightMode === 'day' ? '切换夜间模式' : '切换日间模式'}
          aria-label={dayNightMode === 'day' ? '切换夜间模式' : '切换日间模式'}
          className="flex items-center justify-center rounded-full backdrop-blur-md transition-all duration-150 active:scale-90 cursor-pointer"
          style={{
            width: 'calc(var(--ku) * 8.4)',
            height: 'calc(var(--ku) * 8.4)',
            backgroundColor: iconButtonBg,
            border: `1px solid ${iconButtonBorder}`,
            color: fgPrimary,
          }}
        >
          {dayNightMode === 'day' ? (
            <Sun
              style={{
                width: 'calc(var(--ku) * 4.3)',
                height: 'calc(var(--ku) * 4.3)',
              }}
              strokeWidth={1.9}
            />
          ) : (
            <Moon
              style={{
                width: 'calc(var(--ku) * 4.1)',
                height: 'calc(var(--ku) * 4.1)',
              }}
              strokeWidth={1.9}
            />
          )}
        </button>
      </div>

      {/* Bottom Compact Control Bar (Kugou Landscape Card 3) */}
      <div
        className="kugou-hud-interactive absolute inset-x-0 bottom-0 flex flex-col"
        style={{
          paddingLeft: 'calc(var(--ku) * 5.2)',
          paddingRight: 'calc(var(--ku) * 5.2)',
          paddingBottom: 'calc(var(--ku) * 4.4)',
          gap: 'calc(var(--ku) * 2.6)',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        {/* Thin Interactive Progress Bar */}
        <div
          ref={progressRef}
          className="relative flex w-full items-center cursor-pointer touch-none"
          style={{ height: 'calc(var(--ku) * 3.2)' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onActivity();
            setIsScrubbing(true);
            seekFromClientX(e.clientX);
          }}
        >
          <div
            className="relative w-full rounded-full overflow-hidden"
            style={{
              height: 'calc(var(--ku) * 0.55)',
              backgroundColor: trackBg,
            }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${(progressRatio * 100).toFixed(2)}%`,
                backgroundColor: trackFill,
              }}
            />
          </div>
          <div
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-transform duration-150"
            style={{
              left: `${(progressRatio * 100).toFixed(2)}%`,
              width: 'calc(var(--ku) * 1.9)',
              height: 'calc(var(--ku) * 1.9)',
              backgroundColor: trackFill,
              transform: `translate(-50%, -50%) scale(${isScrubbing ? 1.35 : 1})`,
              boxShadow: isLightSurface
                ? '0 1px 4px rgba(15,23,42,0.28)'
                : '0 0 8px rgba(255,255,255,0.45)',
            }}
          />
        </div>

        {/* Bottom Row: Left Cover+Title, Right 4 Transport Icons */}
        <div
          className="flex items-center justify-between"
          style={{ gap: 'calc(var(--ku) * 4)' }}
        >
          {/* Left: Mini Cover + Song Title - Artist */}
          <div
            className="flex min-w-0 flex-1 items-center"
            style={{ gap: 'calc(var(--ku) * 2.8)' }}
          >
            <div
              className="shrink-0 overflow-hidden"
              style={{
                width: 'calc(var(--ku) * 8.2)',
                height: 'calc(var(--ku) * 8.2)',
                borderRadius: 'calc(var(--ku) * 1.6)',
                backgroundColor: iconButtonBg,
                border: `1px solid ${iconButtonBorder}`,
                boxShadow: '0 4px 14px rgba(0,0,0,0.16)',
              }}
            >
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={title}
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center font-serif"
                  style={{
                    fontSize: 'calc(var(--ku) * 3.2)',
                    color: fgSecondary,
                  }}
                >
                  ♪
                </div>
              )}
            </div>

            <div
              className="min-w-0 truncate font-medium tracking-wide"
              style={{
                fontSize: 'calc(var(--ku) * 3.15)',
                lineHeight: 1.25,
                color: fgPrimary,
              }}
            >
              {displayLabel}
            </div>
          </div>

          {/* Right: 4 Classic Kugou Transport Controls */}
          <div
            className="flex shrink-0 items-center"
            style={{ gap: 'calc(var(--ku) * 5.6)' }}
          >
            <button
              type="button"
              onClick={() => {
                onActivity();
                onPrev();
              }}
              disabled={!canSkip}
              title="上一首"
              aria-label="上一首"
              className="flex items-center justify-center transition-transform duration-150 active:scale-90 disabled:opacity-30 cursor-pointer"
              style={{
                width: 'calc(var(--ku) * 7.6)',
                height: 'calc(var(--ku) * 7.6)',
                color: fgPrimary,
              }}
            >
              <SkipBack
                className="fill-current"
                style={{
                  width: 'calc(var(--ku) * 4.8)',
                  height: 'calc(var(--ku) * 4.8)',
                }}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onActivity();
                onTogglePlay();
              }}
              title={isPlaying ? '暂停' : '播放'}
              aria-label={isPlaying ? '暂停' : '播放'}
              className="flex items-center justify-center transition-transform duration-150 active:scale-90 cursor-pointer"
              style={{
                width: 'calc(var(--ku) * 8.6)',
                height: 'calc(var(--ku) * 8.6)',
                color: fgPrimary,
              }}
            >
              {isPlaying ? (
                <Pause
                  className="fill-current"
                  style={{
                    width: 'calc(var(--ku) * 5.6)',
                    height: 'calc(var(--ku) * 5.6)',
                  }}
                />
              ) : (
                <Play
                  className="fill-current"
                  style={{
                    width: 'calc(var(--ku) * 5.6)',
                    height: 'calc(var(--ku) * 5.6)',
                    marginLeft: 'calc(var(--ku) * 0.4)',
                  }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onActivity();
                onNext();
              }}
              disabled={!canSkip}
              title="下一首"
              aria-label="下一首"
              className="flex items-center justify-center transition-transform duration-150 active:scale-90 disabled:opacity-30 cursor-pointer"
              style={{
                width: 'calc(var(--ku) * 7.6)',
                height: 'calc(var(--ku) * 7.6)',
                color: fgPrimary,
              }}
            >
              <SkipForward
                className="fill-current"
                style={{
                  width: 'calc(var(--ku) * 4.8)',
                  height: 'calc(var(--ku) * 4.8)',
                }}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onActivity();
                setLikedTracks((prev) => ({ ...prev, [trackKey]: !prev[trackKey] }));
              }}
              title={isLiked ? '取消喜欢' : '喜欢'}
              aria-label={isLiked ? '取消喜欢' : '喜欢'}
              className="flex items-center justify-center transition-transform duration-150 active:scale-90 cursor-pointer"
              style={{
                width: 'calc(var(--ku) * 7.6)',
                height: 'calc(var(--ku) * 7.6)',
                color: isLiked ? '#ff3b5c' : fgPrimary,
              }}
            >
              <Heart
                className={isLiked ? 'fill-current' : ''}
                style={{
                  width: 'calc(var(--ku) * 4.8)',
                  height: 'calc(var(--ku) * 4.8)',
                }}
                strokeWidth={1.9}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
