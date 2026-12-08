export interface VttCue {
  start: number;
  end: number;
  text: string;
}

const VTT_CACHE_LIMIT = 8;
const cueCache = new Map<string, VttCue[]>();

function parseTimestamp(token: string): number | null {
  const clean = token.trim().replace(",", ".");
  const parts = clean.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((part) => Number(part));
  if (nums.some((value) => !Number.isFinite(value) || value < 0)) return null;
  if (nums.length === 2) return nums[0] * 60 + nums[1];
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

export function parseWebVtt(raw: string): VttCue[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: VttCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.replace(/\s+$/, ""));
    if (!lines.length) continue;
    const head = lines[0].trim();
    if (
      !head ||
      head.startsWith("WEBVTT") ||
      head.startsWith("NOTE") ||
      head.startsWith("STYLE") ||
      head.startsWith("REGION")
    ) {
      continue;
    }

    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex === -1) continue;
    const timingLine = lines[timingIndex];
    const [rawStart, rawRest] = timingLine.split("-->");
    if (!rawStart || !rawRest) continue;
    const rawEnd = rawRest.trim().split(/\s+/)[0] ?? "";
    const start = parseTimestamp(rawStart);
    const end = parseTimestamp(rawEnd);
    if (start === null || end === null || end <= start) continue;

    const text = lines
      .slice(timingIndex + 1)
      .join("\n")
      .replace(/<(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}>/g, "")
      .trim();
    if (!text) continue;
    cues.push({ start, end, text });
  }

  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export interface HlsSegmentEntry {
  sequence: number;
  url: string;
}

export function parseHlsSegmentEntries(m3u8: string, playlistUrl: string): HlsSegmentEntry[] {
  const entries: HlsSegmentEntry[] = [];
  let mediaSequence = 0;
  let offset = 0;
  for (const rawLine of m3u8.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const seqMatch = line.match(/^#EXT-X-MEDIA-SEQUENCE:(\d+)/i);
      if (seqMatch) {
        const parsed = Number(seqMatch[1]);
        if (Number.isFinite(parsed) && parsed >= 0) mediaSequence = parsed;
      }
      continue;
    }
    try {
      entries.push({
        sequence: mediaSequence + offset,
        url: new URL(line, playlistUrl).toString(),
      });
      offset += 1;
    } catch {
      /* ignore malformed playlist entry */
    }
  }
  return entries;
}

export function parseHlsSegmentUrls(m3u8: string, playlistUrl: string): string[] {
  return parseHlsSegmentEntries(m3u8, playlistUrl).map((entry) => entry.url);
}

export function mergeWebVttCues(existing: readonly VttCue[], incoming: readonly VttCue[]): VttCue[] {
  if (!incoming.length) return [...existing];
  const merged = [...existing];
  const seen = new Set(existing.map((c) => `${c.start}:${c.end}:${c.text}`));
  for (const cue of incoming) {
    const key = `${cue.start}:${cue.end}:${cue.text}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(cue);
    }
  }
  merged.sort((a, b) => a.start - b.start);
  return merged;
}

export function activeCueAt(cues: readonly VttCue[], positionSeconds: number): string {
  if (!cues.length || !Number.isFinite(positionSeconds)) return "";
  const active: string[] = [];
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    if (cue.start > positionSeconds) break;
    if (cue.end > positionSeconds) active.push(cue.text);
  }
  return active.join("\n").trim();
}

export async function fetchWebVttCues(url: string, signal?: AbortSignal): Promise<VttCue[]> {
  if (!url) return [];
  const cached = cueCache.get(url);
  if (cached && cached.length > 0) return cached;

  try {
    const response = await fetch(url, signal ? { signal } : undefined);
    if (!response.ok) return [];
    const text = await response.text();
    const parsed = parseWebVtt(text);
    // Never cache empty headers (e.g. truncated 13-byte WEBVTT responses under upstream contention).
    if (parsed.length > 0) {
      cueCache.set(url, parsed);
      if (cueCache.size > VTT_CACHE_LIMIT) {
        const oldest = cueCache.keys().next().value;
        if (oldest !== undefined) cueCache.delete(oldest);
      }
    }
    return parsed;
  } catch {
    return [];
  }
}

export function clearWebVttCache(): void {
  cueCache.clear();
}
