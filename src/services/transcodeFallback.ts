import { PREFERRED_LANGUAGES, type Playlist, useSettings } from "../stores/settings";
import type { PlaybackTarget } from "../types";

export const DEFAULT_PRESERVED_LANGUAGES = ["sv", "swe", "en", "eng", "ar", "ara"] as const;
export const TRANSCODE_HEARTBEAT_MS = 18_000;
export const TRANSCODE_SEEK_DEBOUNCE_MS = 400;

const STARTUP_OR_FORMAT_FAULT =
  /^(?:prepare|listener|tracks)\/|NOT_SUPPORTED|INVALID_PARAMETER|FINITE_FORMAT_UNSUPPORTED|UNKNOWN_NATIVE_ERROR|WebAPIError|UnknownError|NATIVE_ERROR_/i;

const NON_RECOVERABLE_HTTP = /\bhttp\s+(?:401|403|404|410|451)\b/i;

export interface ParsedXtreamVodUrl {
  origin: string;
  basePath: string;
  streamType: "movie" | "series";
  streamId: string;
  extension: string;
  username: string;
  password: string;
}

export interface TranscodeAudioTrackInfo {
  index: number;
  language: string;
  label: string;
  codec?: string;
  channels?: number;
}

export interface TranscodeSubtitleInfo {
  subIndex: number;
  language: string;
  label: string;
  vttUrl: string;
  playlistUrl?: string;
}

export interface TranscodeFallbackSession {
  sessionId: string;
  playlistUrl: string;
  segmentType: string;
  startTime: number;
  durationSecs: number | null;
  rollingWindowSecs: number;
  seekMode: "restart" | "native";
  audioTracks: TranscodeAudioTrackInfo[];
  subtitles: TranscodeSubtitleInfo[];
  heartbeat: () => Promise<void>;
  stop: () => void;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseXtreamVodUrl(address: string): ParsedXtreamVodUrl | null {
  try {
    const url = new URL(address);
    const match = url.pathname.match(/^(.*?)\/(movie|series)\/([^/]+)\/([^/]+)\/([^/?#]+)$/);
    if (!match) return null;
    const filename = safeDecode(match[5]);
    const dot = filename.lastIndexOf(".");
    const streamId = (dot > 0 ? filename.slice(0, dot) : filename).trim();
    const extension = dot > 0 ? filename.slice(dot + 1).trim().toLowerCase() : "";
    if (!streamId) return null;
    return {
      origin: url.origin,
      basePath: match[1].replace(/\/+$/, ""),
      streamType: match[2] === "movie" ? "movie" : "series",
      streamId,
      extension,
      username: safeDecode(match[3]),
      password: safeDecode(match[4]),
    };
  } catch {
    return null;
  }
}

export function preservedLanguagesForPlayback(): string[] {
  const settings = useSettings.getState();
  const list: string[] = [...DEFAULT_PRESERVED_LANGUAGES];
  for (const id of [settings.preferredAudioLanguage, settings.preferredSubtitleLanguage]) {
    if (!id || id === "none") continue;
    const entry = PREFERRED_LANGUAGES.find((item) => item.id === id);
    if (!entry) continue;
    for (const code of entry.codes) {
      if (!list.includes(code)) list.push(code);
    }
  }
  return list;
}

export function isTranscodeFallbackCandidate(target: PlaybackTarget, fault: string): boolean {
  if (!fault || fault === "TV_ONLY" || target.mode !== "finite") return false;
  if (target.kind !== "movie" && target.kind !== "episode") return false;
  if (NON_RECOVERABLE_HTTP.test(fault) || !STARTUP_OR_FORMAT_FAULT.test(fault)) return false;
  const parsed = parseXtreamVodUrl(target.url);
  if (!parsed) return false;
  return parsed.extension !== "m3u8" && parsed.extension !== "m3u";
}

function apiBasesFor(parsed: ParsedXtreamVodUrl, playlist?: Playlist): string[] {
  const bases = [`${parsed.origin}${parsed.basePath}`];
  if (playlist?.source.kind === "xtream") {
    try {
      const serverUrl = new URL(playlist.source.server);
      const serverBase = `${serverUrl.origin}${serverUrl.pathname.replace(/\/+$/, "")}`;
      if (!bases.includes(serverBase)) bases.push(serverBase);
    } catch {
      /* ignore invalid playlist server URL */
    }
  }
  return bases;
}

function authFields(parsed: ParsedXtreamVodUrl, playlist?: Playlist) {
  if (playlist?.source.kind === "xtream") {
    const token =
      playlist.source.token?.trim() ||
      (!playlist.source.password && playlist.source.username.trim()
        ? playlist.source.username.trim()
        : undefined);
    const username = token ?? playlist.source.username;
    const password = token ?? playlist.source.password;
    return { username, password, ...(token ? { token } : {}) };
  }
  const token =
    parsed.username && parsed.username === parsed.password ? parsed.username : undefined;
  return {
    username: parsed.username,
    password: parsed.password,
    ...(token ? { token } : {}),
  };
}

function parseAudioTracks(raw: unknown): TranscodeAudioTrackInfo[] {
  if (!Array.isArray(raw)) return [];
  const tracks: TranscodeAudioTrackInfo[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const rawIdx = typeof entry.index === "number" && Number.isFinite(entry.index) ? entry.index : i;
    const language = typeof entry.language === "string" && entry.language.trim() ? entry.language.trim() : "und";
    const label = typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : language.toUpperCase();
    const codec = typeof entry.codec === "string" && entry.codec.trim() ? entry.codec.trim() : undefined;
    const channels =
      typeof entry.channels === "number" && Number.isFinite(entry.channels) && entry.channels > 0
        ? entry.channels
        : undefined;
    tracks.push({ index: rawIdx, language, label, ...(codec ? { codec } : {}), ...(channels ? { channels } : {}) });
  }
  return tracks;
}

function parseSubtitles(
  raw: unknown,
  origin: string,
  masterPlaylistUrl: string,
  auth: { username: string; password: string; token?: string },
): TranscodeSubtitleInfo[] {
  if (!Array.isArray(raw)) return [];
  const list: TranscodeSubtitleInfo[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const rawUrl = typeof entry.vtt_url === "string" ? entry.vtt_url.trim() : "";
    if (!rawUrl) continue;
    let vttUrl = "";
    try {
      const url = new URL(rawUrl, `${origin}/`);
      if (
        !url.searchParams.has("token") &&
        !url.searchParams.has("username") &&
        !url.searchParams.has("password")
      ) {
        if (auth.token) {
          url.searchParams.set("token", auth.token);
        } else if (auth.username) {
          url.searchParams.set("username", auth.username);
          if (auth.password) url.searchParams.set("password", auth.password);
        }
      }
      vttUrl = url.toString();
    } catch {
      continue;
    }
    let playlistUrl: string | undefined;
    const rawPlaylist = typeof entry.playlist === "string" ? entry.playlist.trim() : "";
    if (rawPlaylist) {
      try {
        playlistUrl = new URL(rawPlaylist, masterPlaylistUrl).toString();
      } catch {
        playlistUrl = undefined;
      }
    }
    const subIndex =
      typeof entry.sub_index === "number" && Number.isFinite(entry.sub_index) && entry.sub_index >= 0
        ? entry.sub_index
        : i;
    const language = typeof entry.language === "string" && entry.language.trim() ? entry.language.trim() : "und";
    const label = typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : language.toUpperCase();
    list.push({ subIndex, language, label, vttUrl, ...(playlistUrl ? { playlistUrl } : {}) });
  }
  return list;
}

export async function startHlsCopyFallback(
  target: PlaybackTarget,
  playlist?: Playlist,
  signal?: AbortSignal,
  startTimeOverride?: number,
): Promise<TranscodeFallbackSession | null> {
  const parsed = parseXtreamVodUrl(target.url);
  if (!parsed || parsed.extension === "m3u8" || parsed.extension === "m3u") return null;

  const requestedStart =
    startTimeOverride !== undefined && Number.isFinite(startTimeOverride)
      ? Math.max(0, Math.floor(startTimeOverride))
      : target.resumeAt && target.resumeAt > 0
        ? Math.floor(target.resumeAt)
        : 0;

  const bases = apiBasesFor(parsed, playlist);
  const auth = authFields(parsed, playlist);
  const payload = JSON.stringify({
    stream_type: parsed.streamType,
    stream_id: /^\d+$/.test(parsed.streamId) ? Number(parsed.streamId) : parsed.streamId,
    exact_id: false,
    mode: "hls_copy",
    start_time: requestedStart,
    preserve_languages: preservedLanguagesForPlayback(),
    ...auth,
  });

  for (const base of bases) {
    if (signal?.aborted) return null;
    try {
      const response = await fetch(`${base}/api/player/transcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        ...(signal ? { signal } : {}),
      });
      if (!response.ok) continue;
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      const sessionId = typeof data?.session_id === "string" ? data.session_id.trim() : "";
      const rawPlaylistUrl =
        typeof data?.playlist_url === "string" ? data.playlist_url.trim() : "";
      if (!sessionId || !rawPlaylistUrl || !/\.m3u8(?:$|\?)/i.test(rawPlaylistUrl)) continue;
      const apiOrigin = new URL(base).origin;
      const playlistUrl = new URL(rawPlaylistUrl, `${apiOrigin}/`).toString();
      if (playlistUrl === target.url) continue;

      const startTime =
        typeof data?.start_time === "number" && Number.isFinite(data.start_time)
          ? Math.max(0, data.start_time)
          : requestedStart;
      const durationSecs =
        typeof data?.duration_secs === "number" &&
        Number.isFinite(data.duration_secs) &&
        data.duration_secs > 0
          ? data.duration_secs
          : null;
      const rollingWindowSecs =
        typeof data?.rolling_window_secs === "number" &&
        Number.isFinite(data.rolling_window_secs) &&
        data.rolling_window_secs > 0
          ? data.rolling_window_secs
          : 180;
      const seekMode = data?.seek_mode === "restart" ? "restart" : "native";
      const segmentType =
        typeof data?.segment_type === "string" && data.segment_type.trim()
          ? data.segment_type.trim()
          : "mpegts";

      let stopped = false;
      const sessionPath = `${base}/api/player/transcode/${encodeURIComponent(sessionId)}`;
      return {
        sessionId,
        playlistUrl,
        segmentType,
        startTime,
        durationSecs,
        rollingWindowSecs,
        seekMode,
        audioTracks: parseAudioTracks(data?.audio_tracks),
        subtitles: parseSubtitles(data?.subtitles, apiOrigin, playlistUrl, auth),
        heartbeat: async () => {
          if (stopped) return;
          try {
            await fetch(`${sessionPath}/heartbeat`, { method: "POST" });
          } catch {
            /* best effort lease keepalive */
          }
        },
        stop: () => {
          if (stopped) return;
          stopped = true;
          try {
            void fetch(sessionPath, { method: "DELETE", keepalive: true }).catch(() => {});
          } catch {
            /* ignore shutdown cleanup failure */
          }
        },
      };
    } catch {
      if (signal?.aborted) return null;
    }
  }
  return null;
}
