import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { PlayerEvent } from "../src/services/player";
import type { PlaybackTarget } from "../src/types";

const playerMock = vi.hoisted(() => ({
  instances: [] as Array<{
    emit: (event: PlayerEvent) => void;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resumePlayback: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    seekBy: ReturnType<typeof vi.fn>;
    position: number;
    duration: number;
  }>,
}));

const repairMock = vi.hoisted(() => ({
  idleRepair: vi.fn(),
  prepare: vi.fn(),
  repair: vi.fn(),
  revalidate: vi.fn(),
}));

import { formatAudioCodec, formatTrackLanguage } from "../src/services/player";

vi.mock("../src/services/player", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/services/player")>();
  return {
    onTizen: () => true,
    formatAudioCodec: actual.formatAudioCodec,
    formatTrackLanguage: actual.formatTrackLanguage,
    Player: class {
      play = vi.fn(
        (
          _url: string,
          _buffer?: number,
          _mode?: "live" | "finite",
          _start?: number,
          timeline?: { baseOffsetSeconds?: number; totalDurationSeconds?: number | null },
        ) => {
          this.baseOffset = timeline?.baseOffsetSeconds ?? 0;
          this.totalDuration = timeline?.totalDurationSeconds ?? null;
          this.position = 0;
        },
      );
      pause = vi.fn();
      resumePlayback = vi.fn();
      retire = vi.fn();
      stop = vi.fn();
      seekBy = vi.fn().mockResolvedValue(true);
      setAudioTrack = vi.fn();
      setSubtitleTrack = vi.fn();
      silenceNativeSubtitles = vi.fn();
      position = 0;
      duration = 100;
      baseOffset = 0;
      totalDuration: number | null = null;
      constructor(public emit: (event: PlayerEvent) => void) {
        playerMock.instances.push(this);
      }
      hide() {}
      show() {}
      setFit() {}
      setMuted() {}
      adjustVolume() {}
      getStats() {
        return { engine: "AVPlay", switches: 0 };
      }
      getPosition() {
        return this.baseOffset + this.position;
      }
      getDuration() {
        return this.totalDuration ?? this.duration;
      }
      resumeLive(url: string) {
        this.play(url);
      }
    },
  };
});

// Keep references used in mock typing clean
void formatAudioCodec;
void formatTrackLanguage;

vi.mock("../src/services/repair", () => ({
  idleRepair: repairMock.idleRepair,
  pauseRepair: vi.fn(),
  prepare: repairMock.prepare,
  repair: repairMock.repair,
  rememberNeedsRepair: vi.fn(),
  revalidate: repairMock.revalidate,
  resumeRepair: vi.fn(),
  stopRepair: vi.fn(),
}));

import { httpFallback, useTuner } from "../src/hooks/useTuner";

const live: PlaybackTarget = {
  id: "live-1",
  playlistId: "playlist-1",
  mode: "live",
  kind: "live",
  name: "Live",
  group: "News",
  logo: "",
  url: "http://example.invalid/live.m3u8",
};

const movie: PlaybackTarget = {
  id: "movie-1",
  playlistId: "playlist-1",
  mode: "finite",
  kind: "movie",
  name: "Movie",
  group: "Cinema",
  logo: "",
  url: "http://example.invalid/movie.mp4",
  resumeAt: 25,
};

const episode: PlaybackTarget = {
  ...movie,
  id: "episode-1",
  kind: "episode",
  name: "Episode",
  url: "http://example.invalid/episode.mp4",
};

function mount(compatibility = true) {
  return renderHook(() =>
    useTuner({
      list: [live],
      fit: "fit",
      rememberLast: vi.fn(),
      onNamed: vi.fn(),
      onPicture: vi.fn(),
      onFault: vi.fn(),
      compatibility,
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  playerMock.instances.length = 0;
  repairMock.idleRepair.mockReset();
  repairMock.prepare.mockReset();
  repairMock.repair.mockReset();
  repairMock.revalidate.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test.each([
  ["live channel", live],
  ["movie", movie],
  ["series episode", episode],
])("reselecting the current %s does not restart playback", (_label, target) => {
  const { result } = mount(false);

  act(() => result.current.start(target));
  act(() => result.current.start(target));

  expect(playerMock.instances[0].play).toHaveBeenCalledOnce();
});

test("finite targets bypass compatibility preparation and start at their resume position", () => {
  const { result } = mount();
  act(() => result.current.start(movie));

  expect(repairMock.prepare).not.toHaveBeenCalled();
  expect(repairMock.idleRepair).toHaveBeenCalledOnce();
  expect(playerMock.instances[0].play).toHaveBeenCalledWith(movie.url, undefined, "finite", 25);
});

test("TV-only failure stays navigable without scheduling automatic retries", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  act(() => playerMock.instances[0].emit({ type: "error", code: "TV_ONLY" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(result.current.fault).toBe("TV_ONLY");
  expect(result.current.busy).toBe(false);
  expect(result.current.retryIn).toBe(0);
  expect(playerMock.instances[0].play).toHaveBeenCalledOnce();
  expect(repairMock.prepare).not.toHaveBeenCalled();
});

test("AVPlay on an HTTP preview origin retains the bounded HTTPS fallback", () => {
  const secureMovie = { ...movie, url: "https://example.invalid/movie.mp4" };
  const { result } = mount();
  act(() => result.current.start(secureMovie));
  act(() => playerMock.instances[0].emit({ type: "error", code: "manifestLoadError" }));

  const relayed = new URL("/__openiptv_http_relay__", window.location.origin);
  relayed.searchParams.set("url", "http://example.invalid/movie.mp4");
  expect(playerMock.instances[0].play).toHaveBeenLastCalledWith(
    relayed.toString(),
    undefined,
    "finite",
    25,
  );
  expect(playerMock.instances[0].play).toHaveBeenCalledTimes(2);

  act(() => playerMock.instances[0].emit({ type: "error", code: "manifestLoadError" }));
  expect(playerMock.instances[0].play).toHaveBeenCalledTimes(2);
});

test("AVPlay preview retains the bounded HTTP relay fallback", () => {
  const { result } = mount();
  act(() => result.current.start(movie));
  act(() =>
    playerMock.instances[0].emit({ type: "error", code: "PLAYER_ERROR_NOT_SUPPORTED_FILE" }),
  );

  const relayed = new URL("/__openiptv_http_relay__", window.location.origin);
  relayed.searchParams.set("url", movie.url);
  expect(playerMock.instances[0].play).toHaveBeenLastCalledWith(
    relayed.toString(),
    undefined,
    "finite",
    25,
  );
  expect(playerMock.instances[0].play).toHaveBeenCalledTimes(2);

  act(() =>
    playerMock.instances[0].emit({ type: "error", code: "PLAYER_ERROR_NOT_SUPPORTED_FILE" }),
  );
  expect(playerMock.instances[0].play).toHaveBeenCalledTimes(2);
});

test("packaged TV fallback stays direct because no local relay exists", () => {
  expect(httpFallback("https://provider.example/movie.mp4", "file:", "null")).toBe(
    "http://provider.example/movie.mp4",
  );
  expect(httpFallback("http://provider.example/movie.mp4", "file:", "null")).toBe("");
});

test("finite pause resumes in place and seek delegates to the player", async () => {
  const { result } = mount();
  act(() => result.current.start(movie));
  act(() => playerMock.instances[0].emit({ type: "playing" }));
  act(() => result.current.setPlaying(false));
  expect(playerMock.instances[0].pause).toHaveBeenCalledOnce();

  act(() => result.current.setPlaying(true));
  expect(playerMock.instances[0].resumePlayback).toHaveBeenCalledOnce();
  await act(async () => {
    expect(await result.current.seek(10)).toBe(true);
  });
  expect(playerMock.instances[0].seekBy).toHaveBeenCalledWith(10);
});

test("finite timing is exposed and completion does not retry", () => {
  const { result } = mount();
  act(() => result.current.start(movie));
  playerMock.instances[0].position = 40;
  playerMock.instances[0].duration = 120;
  act(() => vi.advanceTimersByTime(1000));
  expect(result.current.position).toBe(40);
  expect(result.current.duration).toBe(120);

  act(() => playerMock.instances[0].emit({ type: "ended" }));
  expect(result.current.completed).toBe(true);
  expect(result.current.fault).toBe("");
  act(() => vi.advanceTimersByTime(60_000));
  expect(playerMock.instances[0].play).toHaveBeenCalledTimes(1);
});

test("live ended reconnects seamlessly in 250ms without raising fault or burning retry budget across healthy recoveries", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  const engine = playerMock.instances[0];

  // Five server-initiated timeline resets separated by >= 5s of healthy playback
  for (let reset = 1; reset <= 5; reset += 1) {
    act(() => engine.emit({ type: "playing" }));
    await act(() => vi.advanceTimersByTimeAsync(5_500));
    act(() => engine.emit({ type: "ended" }));

    expect(result.current.fault).toBe("");
    expect(result.current.busy).toBe(true);
    expect(result.current.attempt).toBe(0);

    await act(() => vi.advanceTimersByTimeAsync(249));
    expect(engine.play).toHaveBeenCalledTimes(reset);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(engine.play).toHaveBeenCalledTimes(reset + 1);
    expect(result.current.attempt).toBe(0);
    expect(result.current.fault).toBe("");
  }
});

test("rapid back-to-back live ended loops without recovery escalate to bounded STREAM_ENDED backoff", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  const engine = playerMock.instances[0];

  // First ended without playing tries a fast 250ms reconnect
  act(() => engine.emit({ type: "ended" }));
  expect(result.current.fault).toBe("");
  expect(result.current.busy).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(250));
  expect(engine.play).toHaveBeenCalledTimes(2);

  // Back-to-back ended (< 3s) without >= 5s playing escalates to STREAM_ENDED + 4s backoff
  act(() => engine.emit({ type: "ended" }));
  expect(result.current.fault).toBe("STREAM_ENDED");
  expect(result.current.busy).toBe(false);

  await act(() => vi.advanceTimersByTimeAsync(3_999));
  expect(engine.play).toHaveBeenCalledTimes(2);
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(engine.play).toHaveBeenCalledTimes(3);
  expect(result.current.attempt).toBe(1);
});

// Owner policy: budget actual reconnects over a rolling five minutes, not a channel lifetime.
test("three reconnects block the fourth until the oldest attempt expires exactly", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  const engine = playerMock.instances[0];
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const fault = () => act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
  for (const delay of [4000, 8000, 15000]) {
    fault();
    await advance(delay);
  }
  expect(engine.play).toHaveBeenCalledTimes(4);
  expect(result.current.attempt).toBe(3);
  fault();
  fault(); // duplicate notifications cannot queue another attempt
  expect(result.current.retryIn).toBe(0);
  await advance(276999);
  expect(engine.play).toHaveBeenCalledTimes(4);
  await advance(1);
  expect(engine.play).toHaveBeenCalledTimes(5);
  expect(result.current.fault).toBe("");
});

test("brief recovery preserves recent history and stable playback ages it out", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  const engine = playerMock.instances[0];
  for (const delay of [4000, 8000, 15000]) {
    act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
    await act(() => vi.advanceTimersByTimeAsync(delay));
    act(() => engine.emit({ type: "playing" }));
  }
  expect(result.current.attempt).toBe(3);
  await act(() => vi.advanceTimersByTimeAsync(300000));
  act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
  expect(result.current.attempt).toBe(0);
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(engine.play).toHaveBeenCalledTimes(5);
});

test("recovery, stop and source changes cancel pending reconnect ownership", async () => {
  const { result } = mount(false);
  act(() => result.current.start(live));
  const engine = playerMock.instances[0];
  act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
  act(() => engine.emit({ type: "playing" }));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(engine.play).toHaveBeenCalledOnce();
  act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
  act(() =>
    result.current.start({
      ...live,
      playlistId: "new-source",
      url: "https://new.invalid/live",
    }),
  );
  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(engine.play).toHaveBeenCalledTimes(2);
  expect(result.current.attempt).toBe(0);
  act(() => engine.emit({ type: "error", code: "UNSTABLE" }));
  act(() => result.current.clear());
  await act(() => vi.advanceTimersByTimeAsync(300000));
  expect(engine.play).toHaveBeenCalledTimes(2);
});

test("cancelled asynchronous preparation consumes no reconnect or stale playback", async () => {
  let complete!: (value: null) => void;
  repairMock.prepare.mockReturnValue(
    new Promise<null>((resolve) => {
      complete = resolve;
    }),
  );
  const { result } = mount(true);
  act(() => result.current.start(live));
  act(() => result.current.clear());
  await act(async () => {
    complete(null);
    await Promise.resolve();
  });
  expect(playerMock.instances[0].play).not.toHaveBeenCalled();
  expect(result.current.attempt).toBe(0);
});

test("finite MP4 startup failure falls back to hls_copy with heartbeat and cleanup", async () => {
  const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined;
      calls.push({ url, method, body });
      if (url.endsWith("/api/player/transcode")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: "sess-mp4-1",
            playlist_url: "/api/player/transcode/sess-mp4-1/index.m3u8",
            mode: "hls_copy",
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ status: "ok" }) };
    }),
  );

  const mp4Episode: PlaybackTarget = {
    ...episode,
    id: "xtream:playlist-1:episode:424994",
    url: "http://example.invalid/series/viewer/secret/424994.mp4",
    resumeAt: 120,
  };

  const { result } = mount(false);
  act(() => result.current.start(mp4Episode));
  const engine = playerMock.instances[0];
  expect(engine.play).toHaveBeenLastCalledWith(mp4Episode.url, undefined, "finite", 120);

  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: UNKNOWN_NATIVE_ERROR" });
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(calls[0]).toEqual({
    url: "http://example.invalid/api/player/transcode",
    method: "POST",
    body: {
      stream_type: "series",
      stream_id: 424994,
      exact_id: false,
      mode: "hls_copy",
      start_time: 120,
      preserve_languages: ["sv", "swe", "en", "eng", "ar", "ara"],
      username: "viewer",
      password: "secret",
    },
  });
  expect(engine.play).toHaveBeenLastCalledWith(
    "http://example.invalid/api/player/transcode/sess-mp4-1/index.m3u8",
    16,
    "finite",
    undefined,
    { baseOffsetSeconds: 120, totalDurationSeconds: null },
  );
  expect(result.current.fault).toBe("");

  await act(async () => {
    await vi.advanceTimersByTimeAsync(18_000);
  });
  expect(calls.some((c) => c.url.endsWith("/sess-mp4-1/heartbeat") && c.method === "POST")).toBe(
    true,
  );

  // If the hls_copy playlist itself fails, stop the server session and do not loop.
  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: PLAYER_ERROR_INVALID_PARAMETER" });
    await Promise.resolve();
  });
  expect(calls.filter((c) => c.url.endsWith("/api/player/transcode"))).toHaveLength(1);
  expect(calls.some((c) => c.url.endsWith("/sess-mp4-1") && c.method === "DELETE")).toBe(true);
  expect(result.current.fault).toBe("prepare/IDLE: PLAYER_ERROR_INVALID_PARAMETER");
});

test("restart seek debounces rapid scrubs, deletes old session, restarts with start_time, and preserves audio preference", async () => {
  let nextId = 1;
  const requests: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined;
      requests.push({ url, method, body });
      if (url.endsWith("/api/player/transcode")) {
        const sid = `sid-${nextId++}`;
        const start = Number(body?.start_time ?? 0);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: sid,
            playlist_url: `/api/player/transcode/${sid}/index.m3u8`,
            mode: "hls_copy",
            segment_type: "mpegts",
            start_time: start,
            duration_secs: 2823,
            rolling_window_secs: 180,
            seek_mode: "restart",
            audio_tracks: [
              { index: 0, language: "eng", label: "English", codec: "ac3", channels: 6 },
              { index: 1, language: "swe", label: "Swedish", codec: "ac3", channels: 6 },
            ],
            subtitles: [],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ status: "ok" }) };
    }),
  );

  const mp4Target: PlaybackTarget = {
    ...episode,
    id: "xtream:playlist-1:episode:3478",
    url: "http://example.invalid/series/viewer/secret/3478.mp4",
    resumeAt: 0,
  };
  const { result } = mount(false);
  act(() => result.current.start(mp4Target));
  const engine = playerMock.instances[0] as unknown as {
    emit: (e: PlayerEvent) => void;
    play: ReturnType<typeof vi.fn>;
    setAudioTrack: ReturnType<typeof vi.fn>;
    position: number;
  };

  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: UNKNOWN_NATIVE_ERROR" });
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(result.current.duration).toBe(2823);
  act(() => {
    engine.emit({
      type: "tracks",
      audioTracks: [
        { index: 0, language: "und", label: "Default (AC3)", format: "AC3", channels: 6 },
        { index: 1, language: "und", label: "Default (AC3)", format: "AC3", channels: 6 },
      ],
      subtitleTracks: [],
      audioIndex: 0,
      subtitleIndex: -1,
    });
  });
  expect(result.current.audioTracks.map((t) => t.language)).toEqual(["eng", "swe"]);

  // Viewer manually chooses Swedish audio before seeking
  act(() => result.current.setAudioTrack(1));
  engine.position = 20;

  let p1!: Promise<boolean>;
  let p2!: Promise<boolean>;
  act(() => {
    p1 = result.current.seek(60);
    p2 = result.current.seek(240);
  });
  // Optimistic global position update immediately (20 + 60 + 240 = 320)
  expect(result.current.position).toBe(320);

  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(await p1).toBe(true);
  expect(await p2).toBe(true);
  expect(requests.filter((r) => r.url.endsWith("/api/player/transcode"))).toHaveLength(2);
  expect(requests.at(-1)?.body?.start_time).toBe(320);
  expect(requests.some((r) => r.url.endsWith("/sid-1") && r.method === "DELETE")).toBe(true);
  expect(engine.play).toHaveBeenLastCalledWith(
    "http://example.invalid/api/player/transcode/sid-2/index.m3u8",
    16,
    "finite",
    undefined,
    { baseOffsetSeconds: 320, totalDurationSeconds: 2823 },
  );

  // Restarted session automatically re-selects the Swedish audio track chosen before seeking
  act(() => {
    engine.emit({
      type: "tracks",
      audioTracks: [
        { index: 0, language: "eng", label: "English (AC3)", format: "AC3", channels: 6 },
        { index: 1, language: "swe", label: "Swedish (AC3)", format: "AC3", channels: 6 },
      ],
      subtitleTracks: [],
      audioIndex: 0,
      subtitleIndex: -1,
    });
  });
  expect(engine.setAudioTrack).toHaveBeenLastCalledWith(1);
});

test("JS WebVTT fallback populates sv/en/ar subtitles and syncs cues when AVPlay reports 0 TEXT tracks", async () => {
  const { useSettings } = await import("../src/stores/settings");
  useSettings.getState().set("preferredSubtitleLanguage", "swe");

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/api/player/transcode")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: "sid-vtt",
            playlist_url: "/api/player/transcode/sid-vtt/index.m3u8",
            mode: "hls_copy",
            segment_type: "mpegts",
            start_time: 600,
            duration_secs: 2823,
            rolling_window_secs: 180,
            seek_mode: "restart",
            audio_tracks: [],
            subtitles: [
              {
                sub_index: 26,
                language: "swe",
                label: "Swedish",
                vtt_url: "/stream/subtitle/series/3478/26.vtt?exact=1",
              },
              {
                sub_index: 2,
                language: "eng",
                label: "English",
                vtt_url: "/stream/subtitle/series/3478/2.vtt?exact=1",
              },
              {
                sub_index: 0,
                language: "ara",
                label: "Arabic",
                vtt_url: "/stream/subtitle/series/3478/0.vtt?exact=1",
              },
            ],
          }),
        };
      }
      if (url.includes("/26.vtt")) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            "WEBVTT\n\n00:10:02.000 --> 00:10:06.000\nHej på er\n\n00:10:07.000 --> 00:10:10.000\nNästa replik\n",
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );

  const { result } = mount(false);
  act(() =>
    result.current.start({
      ...episode,
      id: "xtream:playlist-1:episode:3478",
      url: "http://example.invalid/series/viewer/secret/3478.mp4",
      resumeAt: 600,
    }),
  );
  const engine = playerMock.instances[0] as unknown as {
    emit: (e: PlayerEvent) => void;
    silenceNativeSubtitles: ReturnType<typeof vi.fn>;
    position: number;
  };

  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: UNKNOWN_NATIVE_ERROR" });
    await Promise.resolve();
    await Promise.resolve();
  });

  engine.position = 3; // global = 600 + 3 = 603s (inside 10:02..10:06 cue)
  await act(async () => {
    engine.emit({
      type: "tracks",
      audioTracks: [{ index: 0, language: "eng", label: "English (AC3)", format: "AC3" }],
      // Simulate Tizen 5.0 AVPlay exposing 3 unusable NOTSET (TEXT/PLAIN) tracks
      subtitleTracks: [
        { index: 0, language: "NOTSET", label: "NOTSET (TEXT/PLAIN)", format: "TEXT/PLAIN" },
        { index: 1, language: "NOTSET", label: "NOTSET (TEXT/PLAIN)", format: "TEXT/PLAIN" },
        { index: 2, language: "NOTSET", label: "NOTSET (TEXT/PLAIN)", format: "TEXT/PLAIN" },
      ],
      audioIndex: 0,
      subtitleIndex: -1,
    });
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(engine.silenceNativeSubtitles).toHaveBeenCalled();
  expect(result.current.subtitleTracks.map((t) => `${t.language}:${t.label}`)).toEqual([
    "swe:Swedish (VTT)",
    "eng:English (VTT)",
    "ara:Arabic (VTT)",
  ]);
  expect(result.current.currentSubtitleTrack).toBe(26);
  expect(result.current.subtitleText).toBe("Hej på er");

  // Disable via Off (-1) clears subtitle immediately
  act(() => result.current.setSubtitleTrack(-1));
  expect(result.current.currentSubtitleTrack).toBe(-1);
  expect(result.current.subtitleText).toBe("");

  useSettings.getState().set("preferredSubtitleLanguage", "none");
});

test("segmented sub_k.m3u8 WebVTT polling renders cues synced to stream-local timestamps without duplicate fetches", async () => {
  const { useSettings } = await import("../src/stores/settings");
  useSettings.getState().set("preferredSubtitleLanguage", "swe");

  let vttPlaylistFetches = 0;
  let segFetches = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/api/player/transcode")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: "sid-seg",
            playlist_url: "/api/player/transcode/sid-seg/index.m3u8",
            mode: "hls_copy",
            segment_type: "mpegts",
            start_time: 600,
            duration_secs: 1800,
            rolling_window_secs: 180,
            seek_mode: "restart",
            audio_tracks: [],
            subtitles: [
              {
                sub_index: 26,
                language: "swe",
                label: "Swedish",
                playlist: "sub_0.m3u8",
                vtt_url: "/stream/subtitle/series/3478/26.vtt?exact=1",
              },
            ],
          }),
        };
      }
      if (url.endsWith("/sid-seg/sub_0.m3u8")) {
        vttPlaylistFetches += 1;
        return {
          ok: true,
          status: 200,
          text: async () => "#EXTM3U\n#EXTINF:4.5,\nsub_0_00000.vtt\n",
        };
      }
      if (url.endsWith("/sid-seg/sub_0_00000.vtt")) {
        segFetches += 1;
        return {
          ok: true,
          status: 200,
          text: async () => "WEBVTT\n\n00:01.000 --> 00:05.000\nSvenskt segment\n",
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );

  const { result } = mount(false);
  act(() =>
    result.current.start({
      ...episode,
      id: "xtream:playlist-1:episode:3478",
      url: "http://example.invalid/series/viewer/secret/3478.mp4",
      resumeAt: 600,
    }),
  );
  const engine = playerMock.instances[0] as unknown as {
    emit: (e: PlayerEvent) => void;
    position: number;
  };

  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: UNKNOWN_NATIVE_ERROR" });
    await Promise.resolve();
    await Promise.resolve();
  });

  engine.position = 3; // stream-local 3s (global 603s) -> matches 00:01..00:05 in sub_0_00000.vtt
  await act(async () => {
    engine.emit({
      type: "tracks",
      audioTracks: [],
      subtitleTracks: [{ index: 0, language: "NOTSET", label: "NOTSET (TEXT/PLAIN)", format: "TEXT/PLAIN" }],
      audioIndex: 0,
      subtitleIndex: -1,
    });
    // Emit duplicate tracks event (e.g. READY + PLAYING) — must NOT re-restart or double-fetch!
    engine.emit({
      type: "tracks",
      audioTracks: [],
      subtitleTracks: [{ index: 0, language: "NOTSET", label: "NOTSET (TEXT/PLAIN)", format: "TEXT/PLAIN" }],
      audioIndex: 0,
      subtitleIndex: -1,
    });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(vttPlaylistFetches).toBe(1);
  expect(segFetches).toBe(1);
  expect(result.current.subtitleText).toBe("Svenskt segment");

  useSettings.getState().set("preferredSubtitleLanguage", "none");
});

test("segmented sub_k.m3u8 re-fetches wrapped segment filenames when EXT-X-MEDIA-SEQUENCE advances (beyond 5 minutes)", async () => {
  vi.useFakeTimers();
  const { useSettings } = await import("../src/stores/settings");
  useSettings.getState().set("preferredSubtitleLanguage", "swe");

  let playlistPoll = 0;
  const cacheModes: Array<RequestCache | undefined> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/player/transcode")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: "sid-wrap",
            playlist_url: "/api/player/transcode/sid-wrap/index.m3u8",
            mode: "hls_copy",
            segment_type: "mpegts",
            start_time: 0,
            duration_secs: 3600,
            rolling_window_secs: 180,
            seek_mode: "restart",
            audio_tracks: [],
            subtitles: [
              {
                sub_index: 26,
                language: "swe",
                label: "Swedish",
                playlist: "sub_0.m3u8",
                vtt_url: "/stream/subtitle/movie/101/26.vtt?exact=1",
              },
            ],
          }),
        };
      }
      if (url.endsWith("/sid-wrap/sub_0.m3u8")) {
        playlistPoll += 1;
        cacheModes.push(init?.cache);
        if (playlistPoll === 1) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:4.0,\nsub_0_00000.vtt\n",
          };
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA-SEQUENCE:50\n#EXTINF:4.0,\nsub_0_00000.vtt\n",
        };
      }
      if (url.endsWith("/sid-wrap/sub_0_00000.vtt")) {
        cacheModes.push(init?.cache);
        return {
          ok: true,
          status: 200,
          text: async () =>
            playlistPoll === 1
              ? "WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nTidig text\n"
              : "WEBVTT\n\n00:05:01.000 --> 00:05:06.000\nFem minuters text\n",
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );

  const { result } = mount(false);
  act(() =>
    result.current.start({
      ...movie,
      id: "xtream:playlist-1:movie:101",
      url: "http://example.invalid/movie/viewer/secret/101.mp4",
    }),
  );
  const engine = playerMock.instances[0] as unknown as {
    emit: (e: PlayerEvent) => void;
    position: number;
  };

  await act(async () => {
    engine.emit({ type: "error", code: "prepare/IDLE: UNKNOWN_NATIVE_ERROR" });
    await Promise.resolve();
    await Promise.resolve();
  });

  engine.position = 2;
  await act(async () => {
    engine.emit({
      type: "tracks",
      audioTracks: [],
      subtitleTracks: [],
      audioIndex: 0,
      subtitleIndex: -1,
    });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(result.current.subtitleText).toBe("Tidig text");

  // Advance poll timer after FFmpeg -segment_wrap reuses sub_0_00000.vtt at MEDIA-SEQUENCE:50
  engine.position = 303; // 05:03
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3100);
  });

  expect(result.current.subtitleText).toBe("Fem minuters text");
  expect(cacheModes.every((mode) => mode === "no-store")).toBe(true);

  useSettings.getState().set("preferredSubtitleLanguage", "none");
  vi.useRealTimers();
});
