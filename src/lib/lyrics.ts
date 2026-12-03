export interface LyricLine {
  time: number;
  text: string;
  translation?: string;
}

export function parseLRC(lrc: string): LyricLine[] {
  const lines = lrc.split('\n');
  const result: LyricLine[] = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;
  
  for (const line of lines) {
    const match = timeRegex.exec(line);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      let msStr = match[3];
      if (msStr.length === 2) msStr += '0';
      const milliseconds = parseInt(msStr, 10);
      
      const time = minutes * 60 + seconds + milliseconds / 1000;
      const text = line.replace(timeRegex, '').trim();
      if (text) {
          result.push({ time, text });
      }
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

/**
 * Parse original LRC plus optional translated LRC (and also handle inline dual-timestamp LRC).
 * Matches each translation line to the closest original line within 0.45s.
 */
export function parseBilingualLRC(lrc: string, translatedLrc?: string): LyricLine[] {
  const raw = parseLRC(lrc);
  const merged: LyricLine[] = [];

  for (const item of raw) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(item.time - prev.time) < 0.15 && !prev.translation && item.text !== prev.text) {
      prev.translation = item.text;
    } else {
      merged.push({ ...item });
    }
  }

  if (translatedLrc && translatedLrc.trim()) {
    const transLines = parseLRC(translatedLrc);
    for (const tLine of transLines) {
      let bestIdx = -1;
      let bestDiff = 0.45;
      for (let i = 0; i < merged.length; i++) {
        const diff = Math.abs(merged[i].time - tLine.time);
        if (diff <= bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1 && tLine.text !== merged[bestIdx].text) {
        merged[bestIdx].translation = tLine.text;
      }
    }
  }

  return merged;
}
