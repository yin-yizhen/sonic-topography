import React, { useMemo, useEffect, useLayoutEffect, useState, useRef } from 'react';
import { parseBilingualLRC, type LyricLine } from '../../lib/lyrics';
import { engine } from '../../lib/AudioEngine';
import { type LyricsSettings, type LyricStyleConfig, type LyricsStyleType } from '../../lib/lyricsSettings';
import { wrapLyricTextLines } from '../../lib/lyricLineWrapping';

export type MergedLyricsConfig = LyricStyleConfig & { style: LyricsStyleType };

interface LyricsDisplayProps {
  lrcText: string;
  translatedLrcText?: string;
  currentTime: number;
  accentHex?: string;
  isPlaying?: boolean;
  isLightScene?: boolean;
  lyricsSettings: MergedLyricsConfig;
}

export const LyricsDisplay: React.FC<LyricsDisplayProps> = ({ lrcText, translatedLrcText = '', currentTime, accentHex = '#00ffff', isPlaying = true, isLightScene = false, lyricsSettings }) => {
  const lyrics = useMemo(() => parseBilingualLRC(lrcText, translatedLrcText), [lrcText, translatedLrcText]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const activeTextRef = useRef<HTMLDivElement>(null);
  const [offsetY, setOffsetY] = useState(0);

  useEffect(() => {
    let newIndex = -1;
    for (let i = 0; i < lyrics.length; i++) {
        if (currentTime >= lyrics[i].time - 0.2) { // 0.2s anticipation
            newIndex = i;
        } else {
            break;
        }
    }
    setActiveIndex(newIndex);
  }, [currentTime, lyrics]);

  useEffect(() => {
     if (scrollWrapperRef.current && containerRef.current) {
         if (activeIndex !== -1) {
             const activeEl = scrollWrapperRef.current.children[activeIndex + 1] as HTMLElement; // +1 for timeline line
             if (activeEl) {
                 const containerCenter = containerRef.current.clientHeight / 2;
                 const elTop = activeEl.offsetTop;
                 const elHeight = activeEl.clientHeight;
                 setOffsetY(containerCenter - elTop - elHeight / 2);
             }
         } else {
             // If before first lyric, show the first lyric a bit lower, or just center the top
             if (scrollWrapperRef.current.children.length > 1) {
                 const firstEl = scrollWrapperRef.current.children[1] as HTMLElement;
                 if (firstEl) {
                     const containerCenter = containerRef.current.clientHeight / 2;
                     const elTop = firstEl.offsetTop;
                     // offset it so the first lyric is a bit below the center
                     setOffsetY(containerCenter - elTop + 60);
                 }
             } else {
                 setOffsetY(0);
             }
         }
     }
  }, [activeIndex, currentTime]);

    const karaokeHex = lyricsSettings.followThemeKaraoke ? accentHex : lyricsSettings.karaokeColor;
    const renderWrappedLyricText = (text: string) => (
      wrapLyricTextLines(text, lyricsSettings.maxCharsPerLine).map((line, lineIndex, lines) => (
        <React.Fragment key={`${lineIndex}-${line}`}>
          {Array.from(line).map((char: string, charIndex: number) => (
            <span key={`${lineIndex}-${charIndex}`} data-lyric-char="true" style={{ color: lyricsSettings.fontColor }}>{char}</span>
          ))}
          {lineIndex < lines.length - 1 && <br />}
        </React.Fragment>
      ))
    );

    useEffect(() => {
    let animationFrameId: number;
    const activeLine = lyrics[activeIndex];
    const nextLine = lyrics[activeIndex + 1];
    if (!activeLine || lyricsSettings.style !== 'songyancai') return; // handled separately or non-karaoke optical styles

    const startTime = activeLine.time;
    const duration = nextLine ? nextLine.time - startTime : 4;

    const updateKaraoke = () => {
       if (activeTextRef.current && engine.audioElement) {
          const currentAudioTime = engine.audioElement.currentTime;
          let progress = 0;
          if (currentAudioTime >= startTime) {
             progress = Math.min(1, (currentAudioTime - startTime) / duration);
          }
          
          const container = activeTextRef.current.firstElementChild as HTMLElement;
          if (container) {
             const spans = container.querySelectorAll<HTMLElement>('[data-lyric-char="true"]');
             const totalChars = spans.length;
             if (totalChars > 0) {
                 const fadeWindow = Math.max(3, totalChars * 0.15);
                 const currentFloatIndex = progress * (totalChars + fadeWindow);
                 for (let i = 0; i < totalChars; i++) {
                     const span = spans[i];
                     const diff = currentFloatIndex - i;
                     let opacity = 0;
                     if (diff >= fadeWindow) opacity = 1;
                     else if (diff <= 0) opacity = 0;
                     else opacity = diff / fadeWindow;
                     
                     const mixPercentage = (opacity * 100).toFixed(1);
                     const newColor = `color-mix(in srgb, ${karaokeHex} ${mixPercentage}%, ${lyricsSettings.fontColor})`;
                     if (span.style.color !== newColor) {
                         span.style.color = newColor;
                     }
                 }
             }
          }
       }
       animationFrameId = requestAnimationFrame(updateKaraoke);
    };
    updateKaraoke();
    return () => cancelAnimationFrame(animationFrameId);
  }, [activeIndex, lyrics, lyricsSettings, accentHex]);

  if (lyrics.length === 0) return null;

  if (lyricsSettings.style === 'spatial-wall') return null;

  if (lyricsSettings.style === 'title-card') {
    return (
      <TitleCardLyrics
        lyrics={lyrics}
        activeIndex={activeIndex}
        lyricsSettings={lyricsSettings}
        isPlaying={isPlaying}
        isLightScene={isLightScene}
      />
    );
  }

  if (lyricsSettings.style === 'focus-plane') {
    return (
      <FocusPlaneLyrics
        lyrics={lyrics}
        activeIndex={activeIndex}
        lyricsSettings={lyricsSettings}
        isPlaying={isPlaying}
        isLightScene={isLightScene}
        accentHex={accentHex}
      />
    );
  }

  if (lyricsSettings.style === 'editorial-margin') {
    return (
      <EditorialMarginLyrics
        lyrics={lyrics}
        activeIndex={activeIndex}
        lyricsSettings={lyricsSettings}
        isPlaying={isPlaying}
        isLightScene={isLightScene}
      />
    );
  }

  if (lyricsSettings.style === 'dynamic-bounce') {
     return (
        <DynamicBounceLyrics 
           lyrics={lyrics} 
           activeIndex={activeIndex} 
           lyricsSettings={lyricsSettings} 
           accentHex={accentHex} 
           isPlaying={isPlaying} 
        />
     );
  }

  return (
    <div 
        ref={containerRef}
        className={`absolute left-[80px] top-[40vh] -translate-y-1/2 h-[60vh] w-[800px] overflow-hidden pointer-events-none select-none z-40 transition-all duration-1000 ease-out ${isPlaying ? 'opacity-100 translate-x-0 blur-none' : 'opacity-0 -translate-x-[20px] blur-sm'}`}
        style={{ 
            maskImage: 'linear-gradient(to bottom, transparent, black 15%, black 85%, transparent)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 15%, black 85%, transparent)',
            perspective: '1200px',
            perspectiveOrigin: 'left center'
        }}
    >
      <div 
        className="px-[40px] flex flex-col relative w-full h-full" 
        style={{
            transform: 'rotateY(20deg) rotateX(5deg) translateZ(-50px)',
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d'
        }}
      >
        <div 
            ref={scrollWrapperRef}
            className="flex flex-col relative w-full"
            style={{ 
                transform: `translateY(${offsetY}px)`,
                transition: 'transform 800ms cubic-bezier(0.2, 0.8, 0.2, 1)'
            }}
        >
            {/* Continuous vertical timeline line */}
            <div className="absolute left-[8px] top-0 bottom-0 w-[1px] bg-white/10 shadow-[0_0_10px_rgba(255,255,255,0.1)]"></div>

            {lyrics.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = idx < activeIndex;
              return (
                <div
                  key={idx}
                  className="relative pl-[40px] py-[14px] w-full transition-all duration-700 ease-out"
                >
                  {/* Timeline Dot */}
                  <div className="absolute left-[8px] top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
                     {isActive ? (
                        <div 
                          className="w-4 h-4 rounded-full border-[2px] flex items-center justify-center bg-black/50 transition-all duration-500 ease-out"
                          style={{ borderColor: accentHex, color: accentHex, boxShadow: `0 0 15px ${accentHex}88` }}
                        >
                           <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accentHex }}></div>
                        </div>
                     ) : (
                        <div className="w-[3px] h-[3px] rounded-full bg-white/20 transition-all duration-500 ease-out" style={{ boxShadow: isPast ? `0 0 5px ${accentHex}44` : 'none', backgroundColor: isPast ? accentHex : 'rgba(255,255,255,0.2)' }}></div>
                     )}
                  </div>

                  {/* Lyric Text Container */}
                  <div
                    ref={isActive ? activeTextRef : null}
                    className={`relative whitespace-pre-wrap ${lyricsSettings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} tracking-[0.05em] ${
                        isActive 
                            ? 'font-medium opacity-100' 
                            : isPast
                                ? 'font-normal opacity-40 blur-[1px]' 
                                : 'font-normal opacity-50'
                    }`}
                    style={{
                        fontSize: `${lyricsSettings.activeFontSize}px`,
                        transform: isActive ? 'translateY(0) scale(1.05)' : `translateY(0) scale(${lyricsSettings.inactiveFontSize / lyricsSettings.activeFontSize})`,
                        transformOrigin: 'left center',
                        transition: 'transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 700ms ease-out, filter 700ms ease-out',
                        willChange: 'transform, opacity',
                    }}
                  >
                    {/* Base text with shadow */}
                    <div
                      style={{
                        color: lyricsSettings.fontColor,
                        textShadow: isActive ? `0 0 20px ${lyricsSettings.followThemeGlow ? accentHex : lyricsSettings.glowColor}66, 0 2px 4px rgba(0,0,0,0.8)` : '0 2px 4px rgba(0,0,0,0.8)',
                        transition: 'text-shadow 700ms ease-out'
                      }}
                    >
                        {renderWrappedLyricText(line.text)}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};

const DynamicBounceLyrics: React.FC<{
  lyrics: any[];
  activeIndex: number;
  lyricsSettings: MergedLyricsConfig;
  accentHex: string;
  isPlaying: boolean;
}> = ({ lyrics, activeIndex, lyricsSettings, accentHex, isPlaying }) => {
  const activeTextRef = useRef<HTMLDivElement>(null);
  const activeLine = lyrics[activeIndex];
  const nextLine = lyrics[activeIndex + 1];

  const karaokeHex = lyricsSettings.followThemeKaraoke ? accentHex : lyricsSettings.karaokeColor;
  const renderWrappedLyricText = (text: string) => (
    wrapLyricTextLines(text, lyricsSettings.maxCharsPerLine).map((line, lineIndex, lines) => (
      <React.Fragment key={`${lineIndex}-${line}`}>
        {Array.from(line).map((char: string, charIndex: number) => (
          <span key={`${lineIndex}-${charIndex}`} data-lyric-char="true" style={{ color: lyricsSettings.fontColor }}>{char}</span>
        ))}
        {lineIndex < lines.length - 1 && <br />}
      </React.Fragment>
    ))
  );

  useEffect(() => {
    let animationFrameId: number;
    if (!activeLine) return;
    
    const startTime = activeLine.time;
    const duration = nextLine ? nextLine.time - startTime : 4;

    const updateEffects = () => {
       if (activeTextRef.current && engine.audioElement) {
          // 1. Bounce effect
          const data = engine.getAudioData();
          const rawEnergy = data[lyricsSettings.triggerBand as keyof typeof data];
          const energy = typeof rawEnergy === 'number' ? rawEnergy : 0;
          const scale = 1.0 + (energy * 0.12);
          activeTextRef.current.style.transform = `scale(${scale})`;

          // 2. Karaoke highlight effect
          const currentAudioTime = engine.audioElement.currentTime;
          let progress = 0;
          if (currentAudioTime >= startTime) {
             progress = Math.min(1, (currentAudioTime - startTime) / duration);
          }
          
          const container = activeTextRef.current.firstElementChild as HTMLElement;
          if (container) {
             const spans = container.querySelectorAll<HTMLElement>('[data-lyric-char="true"]');
             const totalChars = spans.length;
             if (totalChars > 0) {
                 const fadeWindow = Math.max(3, totalChars * 0.15);
                 const currentFloatIndex = progress * (totalChars + fadeWindow);
                 for (let i = 0; i < totalChars; i++) {
                     const span = spans[i];
                     const diff = currentFloatIndex - i;
                     let opacity = 0;
                     if (diff >= fadeWindow) opacity = 1;
                     else if (diff <= 0) opacity = 0;
                     else opacity = diff / fadeWindow;
                     
                     const mixPercentage = (opacity * 100).toFixed(1);
                     const newColor = `color-mix(in srgb, ${karaokeHex} ${mixPercentage}%, ${lyricsSettings.fontColor})`;
                     if (span.style.color !== newColor) {
                         span.style.color = newColor;
                     }
                 }
             }
          }
       }
       animationFrameId = requestAnimationFrame(updateEffects);
    };
    updateEffects();
    return () => cancelAnimationFrame(animationFrameId);
  }, [lyricsSettings.triggerBand, activeIndex, lyrics, lyricsSettings, accentHex, activeLine, nextLine]);

  if (!activeLine || activeIndex === -1) return null;

  const positionClasses = {
    'top-left': 'top-20 left-16 items-start justify-start text-left',
    'top-center': 'top-20 left-1/2 -translate-x-1/2 items-center justify-start text-center',
    'top-right': 'top-20 right-16 items-end justify-start text-right',
    'center-left': 'top-1/2 -translate-y-1/2 left-16 items-start justify-center text-left',
    'center': 'top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 items-center justify-center text-center',
    'center-right': 'top-1/2 -translate-y-1/2 right-16 items-end justify-center text-right',
    'bottom-left': 'bottom-[20vh] left-16 items-start justify-end text-left',
    'bottom-center': 'bottom-[20vh] left-1/2 -translate-x-1/2 items-center justify-end text-center',
    'bottom-right': 'bottom-[20vh] right-16 items-end justify-end text-right',
  }[lyricsSettings.position] || 'top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 items-center justify-center text-center';

  return (
    <div className={`absolute z-40 flex flex-col pointer-events-none select-none transition-all duration-1000 ease-out ${isPlaying ? 'opacity-100 blur-none' : 'opacity-0 blur-sm'} ${positionClasses}`}>
      <div
        ref={activeTextRef}
        className={`relative whitespace-pre-wrap ${lyricsSettings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} tracking-[0.05em] font-medium`}
        style={{
          fontSize: `${lyricsSettings.activeFontSize}px`,
          willChange: 'transform'
        }}
      >
        {/* Base text with shadow */}
        <div style={{
          color: lyricsSettings.fontColor,
          textShadow: `0 0 30px ${lyricsSettings.followThemeGlow ? accentHex : lyricsSettings.glowColor}99, 0 4px 10px rgba(0,0,0,0.9)`
          }}>
            {renderWrappedLyricText(activeLine.text)}
          </div>
        </div>
    </div>
  );
};

function getOpticalTextPalette(isLightScene: boolean, accentHex?: string) {
  return isLightScene
    ? {
        primary: 'rgba(26, 30, 32, 0.92)',
        secondary: 'rgba(38, 44, 46, 0.42)',
        hairline: 'rgba(38, 44, 46, 0.18)',
        subtleShadow: '0 1px 12px rgba(255, 255, 255, 0.45)',
      }
    : {
        primary: 'rgba(246, 247, 250, 0.95)',
        secondary: 'rgba(230, 232, 238, 0.40)',
        hairline: 'rgba(255, 255, 255, 0.18)',
        subtleShadow: accentHex
          ? `0 0 26px ${accentHex}44, 0 0 9px ${accentHex}26, 0 2px 14px rgba(0, 0, 0, 0.52)`
          : '0 1px 14px rgba(0, 0, 0, 0.35)',
      };
}

function getOpticalPositionClass(position: MergedLyricsConfig['position'], fallback: string): string {
  const map: Record<string, string> = {
    'top-left': 'top-14 left-16 items-start text-left',
    'top-center': 'top-14 left-1/2 -translate-x-1/2 items-center text-center',
    'top-right': 'top-14 right-16 items-end text-right',
    'center-left': 'top-[38%] -translate-y-1/2 left-16 items-start text-left',
    'center': 'top-[38%] -translate-y-1/2 left-1/2 -translate-x-1/2 items-center text-center',
    'center-right': 'top-[38%] -translate-y-1/2 right-16 items-end text-right',
    'bottom-left': 'bottom-28 left-16 items-start text-left',
    'bottom-center': 'bottom-28 left-1/2 -translate-x-1/2 items-center text-center',
    'bottom-right': 'bottom-28 right-16 items-end text-right',
  };
  return map[position] || fallback;
}

function resolveLineDisplay(
  line: LyricLine,
  mode: MergedLyricsConfig['translationMode'] = 'bilingual',
): { primary: string; secondary: string } {
  if (mode === 'original') {
    return { primary: line.text, secondary: '' };
  }
  if (mode === 'translation') {
    return { primary: line.translation || line.text, secondary: '' };
  }
  return { primary: line.text, secondary: line.translation || '' };
}

function getXYContainerStyle(
  posX: number,
  posY: number,
  textAlign: MergedLyricsConfig['textAlign'] = 'center',
  centerVertical = false,
): React.CSSProperties {
  const tx = textAlign === 'right' ? '-100%' : textAlign === 'center' ? '-50%' : '0%';
  const ty = centerVertical ? '-50%' : '0%';
  return {
    left: `${posX}%`,
    top: `${posY}%`,
    transform: `translate3d(${tx}, ${ty}, 0)`,
  };
}

/**
 * Style 1: Crisp Foreground Title-Card (前景电影片头字)
 * Smooth upward Optical Roll + Focus-Only Translation (策略 A) + free X/Y & negative gap support.
 */
const TitleCardLyrics: React.FC<{
  lyrics: LyricLine[];
  activeIndex: number;
  lyricsSettings: MergedLyricsConfig;
  isPlaying: boolean;
  isLightScene: boolean;
}> = ({ lyrics, activeIndex, lyricsSettings, isPlaying, isLightScene }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [translateY, setTranslateY] = useState(0);

  const lineGap = lyricsSettings.lineGap ?? 18;
  const translationGap = lyricsSettings.translationGap ?? 4;
  const translationMode = lyricsSettings.translationMode ?? 'bilingual';
  const posX = lyricsSettings.posX ?? 8;
  const posY = lyricsSettings.posY ?? 16;
  const textAlign = lyricsSettings.textAlign ?? 'left';

  const palette = getOpticalTextPalette(isLightScene);
  const fontClass = lyricsSettings.fontFamily === 'serif' ? 'font-serif' : 'font-sans';
  const alignClass =
    textAlign === 'right'
      ? 'items-end text-right'
      : textAlign === 'center'
        ? 'items-center text-center'
        : 'items-start text-left';

  const recalcTitleCardOffset = () => {
    const track = trackRef.current;
    if (!track || activeIndex < 0) return;
    const activeEl = track.children[activeIndex] as HTMLElement | undefined;
    if (!activeEl) return;
    setTranslateY(-activeEl.offsetTop + 6);
  };

  useLayoutEffect(() => {
    recalcTitleCardOffset();
  }, [
    activeIndex,
    lyrics,
    lineGap,
    translationGap,
    translationMode,
    lyricsSettings.activeFontSize,
    lyricsSettings.inactiveFontSize,
    lyricsSettings.maxCharsPerLine,
  ]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => recalcTitleCardOffset());
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex, lyrics]);

  if (activeIndex === -1 || !lyrics[activeIndex]) return null;

  const translationFontSize = Math.max(11, Math.round(lyricsSettings.activeFontSize * 0.58));
  const viewportHeight = Math.max(
    110,
    lyricsSettings.activeFontSize * 2.8 + lyricsSettings.inactiveFontSize * 1.8 + Math.max(0, lineGap) * 2,
  );

  return (
    <div
      ref={viewportRef}
      className={`fixed z-40 max-w-[68vw] overflow-hidden pointer-events-none select-none transition-opacity duration-700 ease-out ${isPlaying ? 'opacity-100' : 'opacity-0'}`}
      style={{
        ...getXYContainerStyle(posX, posY, textAlign, false),
        height: `${viewportHeight}px`,
        maskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
      }}
    >
      <div
        ref={trackRef}
        className={`flex flex-col ${alignClass}`}
        style={{
          transform: `translate3d(0, ${translateY}px, 0)`,
          transition: 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
      >
        {lyrics.map((line, idx) => {
          const isActive = idx === activeIndex;
          const isNext = idx === activeIndex + 1;
          const isPast = idx < activeIndex;
          const { primary, secondary } = resolveLineDisplay(line, translationMode);
          return (
            <div
              key={`${idx}-${line.time}`}
              className={`flex flex-col ${alignClass}`}
              style={{
                marginBottom: idx < lyrics.length - 1 ? `${lineGap}px` : '0px',
                opacity: isActive ? 1 : isNext ? 0.42 : isPast ? 0 : 0.14,
                filter: isActive ? 'blur(0px)' : isPast ? 'blur(2.5px)' : 'blur(0.6px)',
                transform: isActive ? 'translateY(0)' : isPast ? 'translateY(-4px)' : 'translateY(0)',
                transition: 'opacity 640ms ease-out, filter 640ms ease-out, transform 640ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div
                className={`${fontClass} font-light tracking-[0.08em] leading-[1.35] whitespace-pre-wrap`}
                style={{
                  fontSize: `${isActive ? lyricsSettings.activeFontSize : lyricsSettings.inactiveFontSize}px`,
                  color: isActive ? palette.primary : palette.secondary,
                  textShadow: isActive ? palette.subtleShadow : 'none',
                  transition: 'color 520ms ease-out',
                }}
              >
                {wrapLyricTextLines(primary, lyricsSettings.maxCharsPerLine).join('\n')}
              </div>
              {secondary && (
                <div
                  className={`${fontClass} font-light tracking-[0.06em] leading-[1.35] whitespace-pre-wrap overflow-hidden`}
                  style={{
                    fontSize: `${translationFontSize}px`,
                    color: palette.primary,
                    maxHeight: isActive ? '4.5em' : '0px',
                    marginTop: isActive ? `${translationGap}px` : '0px',
                    opacity: isActive ? 0.66 : 0,
                    filter: isActive ? 'blur(0px)' : 'blur(2px)',
                    transition:
                      'max-height 560ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 560ms ease-out, opacity 540ms ease-out 100ms, filter 540ms ease-out 100ms',
                  }}
                >
                  {wrapLyricTextLines(secondary, lyricsSettings.maxCharsPerLine + 6).join('\n')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Style 2: Dual-Plane Focus Lyrics (双层景深歌词)
 * Continuous Optical Focus Roll + Focus-Only Translation (策略 A) + free X/Y & negative gap support.
 */
const FocusPlaneLyrics: React.FC<{
  lyrics: LyricLine[];
  activeIndex: number;
  lyricsSettings: MergedLyricsConfig;
  isPlaying: boolean;
  isLightScene: boolean;
  accentHex?: string;
}> = ({ lyrics, activeIndex, lyricsSettings, isPlaying, isLightScene, accentHex }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [translateY, setTranslateY] = useState(0);

  const lineGap = lyricsSettings.lineGap ?? 18;
  const translationGap = lyricsSettings.translationGap ?? 4;
  const translationMode = lyricsSettings.translationMode ?? 'bilingual';
  const posX = lyricsSettings.posX ?? 50;
  const posY = lyricsSettings.posY ?? 22;
  const textAlign = lyricsSettings.textAlign ?? 'center';

  const palette = getOpticalTextPalette(isLightScene, accentHex);
  const fontClass = lyricsSettings.fontFamily === 'serif' ? 'font-serif' : 'font-sans';
  const alignClass =
    textAlign === 'right'
      ? 'items-end text-right'
      : textAlign === 'left'
        ? 'items-start text-left'
        : 'items-center text-center';
  const transformOrigin =
    textAlign === 'right'
      ? 'right center'
      : textAlign === 'left'
        ? 'left center'
        : 'center center';

  const viewportHeight = Math.max(
    180,
    lyricsSettings.activeFontSize * 2.6 + lyricsSettings.inactiveFontSize * 3.4 + Math.max(0, lineGap) * 3.2,
  );

  const recalcFocusOffset = () => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || activeIndex < 0) return;
    const activeEl = track.children[activeIndex] as HTMLElement | undefined;
    if (!activeEl) return;
    const center = viewport.clientHeight / 2;
    setTranslateY(center - activeEl.offsetTop - activeEl.clientHeight / 2);
  };

  useLayoutEffect(() => {
    recalcFocusOffset();
  }, [
    activeIndex,
    lyrics,
    lineGap,
    translationGap,
    translationMode,
    viewportHeight,
    lyricsSettings.activeFontSize,
    lyricsSettings.inactiveFontSize,
    lyricsSettings.maxCharsPerLine,
  ]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => recalcFocusOffset());
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex, lyrics, viewportHeight]);

  if (activeIndex === -1 || !lyrics[activeIndex]) return null;

  const translationFontSize = Math.max(11, Math.round(lyricsSettings.activeFontSize * 0.58));

  return (
    <div
      ref={viewportRef}
      className={`fixed z-40 max-w-[74vw] overflow-hidden pointer-events-none select-none transition-opacity duration-700 ease-out ${isPlaying ? 'opacity-100' : 'opacity-0'}`}
      style={{
        ...getXYContainerStyle(posX, posY, textAlign, true),
        height: `${viewportHeight}px`,
        maskImage: 'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
      }}
    >
      <div
        ref={trackRef}
        className={`flex flex-col ${alignClass}`}
        style={{
          transform: `translate3d(0, ${translateY}px, 0)`,
          transition: 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
      >
        {lyrics.map((line, idx) => {
          const dist = Math.abs(idx - activeIndex);
          const isActive = dist === 0;
          const isNear = dist === 1;
          const blurPx = isActive ? 0 : isNear ? 2.4 : 4.6;
          const scale = isActive ? 1 : isNear ? 0.92 : 0.85;
          const opacity = isActive ? 1 : isNear ? 0.48 : 0.14;
          const { primary, secondary } = resolveLineDisplay(line, translationMode);

          return (
            <div
              key={`${idx}-${line.time}`}
              className={`flex flex-col ${alignClass}`}
              style={{
                marginBottom: idx < lyrics.length - 1 ? `${lineGap}px` : '0px',
                opacity,
                filter: `blur(${blurPx}px)`,
                transform: `scale(${scale})`,
                transformOrigin,
                transition:
                  'opacity 680ms cubic-bezier(0.22, 1, 0.36, 1), filter 680ms cubic-bezier(0.22, 1, 0.36, 1), transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div
                className={`${fontClass} ${isActive ? 'font-normal' : 'font-light'} tracking-[0.08em] leading-[1.35] whitespace-pre-wrap`}
                style={{
                  fontSize: `${isActive ? lyricsSettings.activeFontSize : lyricsSettings.inactiveFontSize}px`,
                  color: isActive ? palette.primary : palette.secondary,
                  textShadow: isActive ? palette.subtleShadow : 'none',
                  transition: 'color 520ms ease-out',
                }}
              >
                {wrapLyricTextLines(primary, lyricsSettings.maxCharsPerLine).join('\n')}
              </div>
              {secondary && (
                <div
                  className={`${fontClass} font-light tracking-[0.06em] leading-[1.35] whitespace-pre-wrap overflow-hidden`}
                  style={{
                    fontSize: `${translationFontSize}px`,
                    color: palette.primary,
                    maxHeight: isActive ? '4.5em' : '0px',
                    marginTop: isActive ? `${translationGap}px` : '0px',
                    opacity: isActive ? 0.66 : 0,
                    filter: isActive ? 'blur(0px)' : 'blur(2.4px)',
                    transition:
                      'max-height 560ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 560ms ease-out, opacity 540ms ease-out 110ms, filter 540ms ease-out 110ms',
                  }}
                >
                  {wrapLyricTextLines(secondary, lyricsSettings.maxCharsPerLine + 6).join('\n')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Style 3: Editorial Margin / Vertical Art-Book Colophon (画册题跋竖排)
 * Continuous horizontal column roll (for CJK vertical poetry) so the next column on the right
 * smoothly glides left to replace the active column; smooth vertical roll for Latin-only.
 */
const EditorialMarginLyrics: React.FC<{
  lyrics: LyricLine[];
  activeIndex: number;
  lyricsSettings: MergedLyricsConfig;
  isPlaying: boolean;
  isLightScene: boolean;
}> = ({ lyrics, activeIndex, lyricsSettings, isPlaying, isLightScene }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [translateX, setTranslateX] = useState(0);
  const [translateY, setTranslateY] = useState(0);

  const lineGap = lyricsSettings.lineGap ?? 18;
  const translationGap = lyricsSettings.translationGap ?? 4;
  const translationMode = lyricsSettings.translationMode ?? 'bilingual';
  const posX = lyricsSettings.posX ?? 8;
  const posY = lyricsSettings.posY ?? 18;
  const textAlign = lyricsSettings.textAlign ?? 'left';

  const activeLine = lyrics[activeIndex];
  const activeResolved = activeLine ? resolveLineDisplay(activeLine, translationMode) : null;
  const hasCjk = activeResolved ? /[\u3040-\u30ff\u3400-\u9fff]/.test(activeResolved.primary) : false;

  const palette = getOpticalTextPalette(isLightScene);
  const fontClass = lyricsSettings.fontFamily === 'serif' ? 'font-serif' : 'font-sans';
  const isRight = textAlign === 'right';
  const translationFontSize = Math.max(11, Math.round(lyricsSettings.activeFontSize * 0.58));

  const recalcEditorialOffset = () => {
    const track = trackRef.current;
    if (!track || activeIndex < 0) return;
    const activeEl = track.children[activeIndex] as HTMLElement | undefined;
    if (!activeEl) return;
    if (hasCjk) {
      setTranslateX(-activeEl.offsetLeft);
    } else {
      setTranslateY(-activeEl.offsetTop);
    }
  };

  useLayoutEffect(() => {
    recalcEditorialOffset();
  }, [
    activeIndex,
    lyrics,
    hasCjk,
    lineGap,
    translationGap,
    translationMode,
    lyricsSettings.activeFontSize,
    lyricsSettings.inactiveFontSize,
    lyricsSettings.maxCharsPerLine,
  ]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => recalcEditorialOffset());
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex, lyrics, hasCjk]);

  if (!activeLine || activeIndex === -1) return null;

  if (hasCjk) {
    const viewportWidth = Math.max(
      180,
      lyricsSettings.activeFontSize * 4.2 + lyricsSettings.inactiveFontSize * 3.0 + Math.max(0, lineGap) * 2.5,
    );
    return (
      <div
        className={`fixed z-40 flex items-start max-h-[68vh] pointer-events-none select-none transition-opacity duration-700 ease-out ${isPlaying ? 'opacity-100' : 'opacity-0'}`}
        style={getXYContainerStyle(posX, posY, textAlign, false)}
      >
        <div
          className="w-px h-28 self-start mt-1 mr-3 shrink-0"
          style={{ backgroundColor: palette.hairline }}
        />
        <div
          className="overflow-hidden"
          style={{
            width: `${viewportWidth}px`,
            maskImage: 'linear-gradient(to right, black 0%, black 72%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, black 0%, black 72%, transparent 100%)',
          }}
        >
          <div
            ref={trackRef}
            className="flex flex-row items-start w-max"
            style={{
              transform: `translate3d(${translateX}px, 0, 0)`,
              transition: 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'transform',
            }}
          >
            {lyrics.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isNext = idx === activeIndex + 1;
              const isPast = idx < activeIndex;
              const { primary, secondary } = resolveLineDisplay(line, translationMode);
              const wrappedPrimary = wrapLyricTextLines(primary, lyricsSettings.maxCharsPerLine).join('\n');
              const wrappedTrans = secondary
                ? wrapLyricTextLines(secondary, lyricsSettings.maxCharsPerLine + 4).join('\n')
                : '';

              return (
                <div
                  key={`em-col-${idx}-${line.time}`}
                  className="flex flex-row items-start shrink-0"
                  style={{
                    marginRight: idx < lyrics.length - 1 ? `${lineGap}px` : '0px',
                    opacity: isActive ? 1 : isNext ? 0.44 : isPast ? 0 : 0.14,
                    filter: isActive ? 'blur(0px)' : isPast ? 'blur(2.4px)' : 'blur(1.2px)',
                    paddingTop: isActive ? '0px' : '16px',
                    transition:
                      'opacity 660ms cubic-bezier(0.22, 1, 0.36, 1), filter 660ms cubic-bezier(0.22, 1, 0.36, 1), padding-top 660ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div
                    className={`${fontClass} font-light tracking-[0.22em] leading-[1.6] whitespace-pre-wrap`}
                    style={{
                      writingMode: 'vertical-rl',
                      textOrientation: 'mixed',
                      fontSize: `${isActive ? lyricsSettings.activeFontSize : lyricsSettings.inactiveFontSize}px`,
                      color: isActive ? palette.primary : palette.secondary,
                      textShadow: isActive ? palette.subtleShadow : 'none',
                    }}
                  >
                    {wrappedPrimary}
                  </div>
                  {wrappedTrans && (
                    <div
                      className={`${fontClass} font-light tracking-[0.18em] leading-[1.55] whitespace-pre-wrap overflow-hidden pt-2`}
                      style={{
                        writingMode: 'vertical-rl',
                        textOrientation: 'mixed',
                        fontSize: `${translationFontSize}px`,
                        color: palette.primary,
                        maxWidth: isActive ? '4.5em' : '0px',
                        marginLeft: isActive ? `${translationGap}px` : '0px',
                        opacity: isActive ? 0.64 : 0,
                        filter: isActive ? 'blur(0px)' : 'blur(2px)',
                        transition:
                          'max-width 560ms cubic-bezier(0.22, 1, 0.36, 1), margin-left 560ms ease-out, opacity 540ms ease-out 100ms, filter 540ms ease-out 100ms',
                      }}
                    >
                      {wrappedTrans}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const latinViewportHeight = Math.max(
    120,
    lyricsSettings.activeFontSize * 2.8 + lyricsSettings.inactiveFontSize * 2.0 + Math.max(0, lineGap) * 2,
  );
  const alignClass = isRight
    ? 'items-end text-right'
    : textAlign === 'center'
      ? 'items-center text-center'
      : 'items-start text-left';

  return (
    <div
      className={`fixed ${alignClass} z-40 flex flex-col max-w-[44vw] pointer-events-none select-none transition-opacity duration-700 ease-out ${isPlaying ? 'opacity-100' : 'opacity-0'}`}
      style={getXYContainerStyle(posX, posY, textAlign, false)}
    >
      <div className="w-10 h-px mb-3" style={{ backgroundColor: palette.hairline }} />
      <div
        className="overflow-hidden w-full"
        style={{
          height: `${latinViewportHeight}px`,
          maskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
        }}
      >
        <div
          ref={trackRef}
          className={`flex flex-col ${alignClass}`}
          style={{
            transform: `translate3d(0, ${translateY}px, 0)`,
            transition: 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform',
          }}
        >
          {lyrics.map((line, idx) => {
            const isActive = idx === activeIndex;
            const isNext = idx === activeIndex + 1;
            const isPast = idx < activeIndex;
            const { primary, secondary } = resolveLineDisplay(line, translationMode);
            return (
              <div
                key={`em-lat-${idx}-${line.time}`}
                className={`flex flex-col ${alignClass}`}
                style={{
                  marginBottom: idx < lyrics.length - 1 ? `${lineGap}px` : '0px',
                  opacity: isActive ? 1 : isNext ? 0.44 : isPast ? 0 : 0.14,
                  filter: isActive ? 'blur(0px)' : isPast ? 'blur(2.4px)' : 'blur(1.2px)',
                  transition: 'opacity 660ms ease-out, filter 660ms ease-out',
                }}
              >
                <div
                  className={`${fontClass} font-light tracking-[0.06em] leading-[1.4] whitespace-pre-wrap`}
                  style={{
                    fontSize: `${isActive ? lyricsSettings.activeFontSize : lyricsSettings.inactiveFontSize}px`,
                    color: isActive ? palette.primary : palette.secondary,
                    textShadow: isActive ? palette.subtleShadow : 'none',
                  }}
                >
                  {wrapLyricTextLines(primary, lyricsSettings.maxCharsPerLine).join('\n')}
                </div>
                {secondary && (
                  <div
                    className={`${fontClass} font-light tracking-[0.05em] leading-[1.35] whitespace-pre-wrap overflow-hidden`}
                    style={{
                      fontSize: `${translationFontSize}px`,
                      color: palette.primary,
                      maxHeight: isActive ? '4.5em' : '0px',
                      marginTop: isActive ? `${translationGap}px` : '0px',
                      opacity: isActive ? 0.65 : 0,
                      filter: isActive ? 'blur(0px)' : 'blur(2px)',
                      transition:
                        'max-height 560ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 560ms ease-out, opacity 540ms ease-out 100ms, filter 540ms ease-out 100ms',
                    }}
                  >
                    {wrapLyricTextLines(secondary, lyricsSettings.maxCharsPerLine + 6).join('\n')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
