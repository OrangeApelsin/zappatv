import { afterEach, expect, test, vi } from "vitest";
import {
  isTranscodeFallbackCandidate,
  parseXtreamVodUrl,
  preservedLanguagesForPlayback,
  startHlsCopyFallback,
} from "../src/services/transcodeFallback";
import {
  activeCueAt,
  clearWebVttCache,
  fetchWebVttCues,
  mergeWebVttCues,
  parseHlsSegmentUrls,
  parseWebVtt,
} from "../src/services/webvtt";
import { useSettings } from "../src/stores/settings";
import type { PlaybackTarget } from "../src/types";

afterEach(() => {
  vi.unstubAllGlobals();
  clearWebVttCache();
  useSettings.getState().reset();
});

const baseMovie: PlaybackTarget = {
  id: "xtream:p1:movie:101",
  playlistId: "p1",
  mode: "finite",
  kind: "movie",
  name: "Test Movie",
  group: "Movies",
  logo: "",
  url: "https://iptv.example.com/movie/zappatok/zappatok/101.mp4",
};

test("parseXtreamVodUrl parses movie and series progressive URLs including tokens", () => {
  expect(parseXtreamVodUrl(baseMovie.url)).toEqual({
    origin: "https://iptv.example.com",
    basePath: "",
    streamType: "movie",
    streamId: "101",
    extension: "mp4",
    username: "zappatok",
    password: "zappatok",
  });

  expect(
    parseXtreamVodUrl("http://192.168.1.10:8000/proxy/series/user/pass/424994.mp4"),
  ).toEqual({
    origin: "http://192.168.1.10:8000",
    basePath: "/proxy",
    streamType: "series",
    streamId: "424994",
    extension: "mp4",
    username: "user",
    password: "pass",
  });
});

test("isTranscodeFallbackCandidate accepts startup MP4 failures and rejects live/HLS/4xx", () => {
  expect(isTranscodeFallbackCandidate(baseMovie, "prepare/IDLE: UNKNOWN_NATIVE_ERROR")).toBe(true);
  expect(
    isTranscodeFallbackCandidate(baseMovie, "prepare/IDLE: PLAYER_ERROR_INVALID_PARAMETER"),
  ).toBe(true);
  expect(
    isTranscodeFallbackCandidate(baseMovie, "prepare/IDLE: PLAYER_ERROR_CONNECTION_FAILED (http 404)"),
  ).toBe(false);
  expect(isTranscodeFallbackCandidate(baseMovie, "TV_ONLY")).toBe(false);
  expect(
    isTranscodeFallbackCandidate(
      { ...baseMovie, url: "https://iptv.example.com/movie/u/p/101.m3u8" },
      "prepare/IDLE: UNKNOWN_NATIVE_ERROR",
    ),
  ).toBe(false);
  expect(
    isTranscodeFallbackCandidate(
      { ...baseMovie, mode: "live", kind: "live" },
      "prepare/IDLE: UNKNOWN_NATIVE_ERROR",
    ),
  ).toBe(false);
});

test("preservedLanguagesForPlayback keeps Swedish, English, and Arabic plus active preferences", () => {
  expect(preservedLanguagesForPlayback()).toEqual(["sv", "swe", "en", "eng", "ar", "ara"]);
  useSettings.getState().set("preferredAudioLanguage", "ger");
  expect(preservedLanguagesForPlayback()).toEqual([
    "sv",
    "swe",
    "en",
    "eng",
    "ar",
    "ara",
    "ger",
    "de",
    "deu",
  ]);
});

test("startHlsCopyFallback sends token auth and stop only fires once", async () => {
  const requests: Array<{ url: string; method: string; body?: string }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({
        url,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      if (url.endsWith("/api/player/transcode")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session_id: "hls-42",
            playlist_url: "/api/player/transcode/hls-42/index.m3u8",
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );

  const session = await startHlsCopyFallback({ ...baseMovie, resumeAt: 65 });
  expect(session).not.toBeNull();
  expect(session!.playlistUrl).toBe("https://iptv.example.com/api/player/transcode/hls-42/index.m3u8");
  expect(JSON.parse(requests[0].body!)).toMatchObject({
    stream_type: "movie",
    stream_id: 101,
    exact_id: false,
    mode: "hls_copy",
    start_time: 65,
    preserve_languages: ["sv", "swe", "en", "eng", "ar", "ara"],
    username: "zappatok",
    password: "zappatok",
    token: "zappatok",
  });

  await session!.heartbeat();
  session!.stop();
  session!.stop();
  expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
    "POST https://iptv.example.com/api/player/transcode",
    "POST https://iptv.example.com/api/player/transcode/hls-42/heartbeat",
    "DELETE https://iptv.example.com/api/player/transcode/hls-42",
  ]);
});

test("startHlsCopyFallback parses v0.57.0 timeline, audio, and subtitle metadata with startTimeOverride", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          session_id: "sid-57",
          playlist_url: "/api/player/transcode/sid-57/index.m3u8",
          mode: "hls_copy",
          segment_type: "mpegts",
          start_time: body.start_time,
          duration_secs: 2823,
          rolling_window_secs: 180,
          seek_mode: "restart",
          audio_tracks: [
            { index: 0, language: "eng", label: "English", codec: "ac3", channels: 6 },
          ],
          subtitles: [
            {
              sub_index: 26,
              language: "swe",
              label: "Swedish",
              vtt_url: "/stream/subtitle/series/101/26.vtt?exact=1",
            },
          ],
        }),
      };
    }),
  );

  const session = await startHlsCopyFallback(
    { ...baseMovie, resumeAt: 120 },
    undefined,
    undefined,
    0,
  );
  expect(session).toMatchObject({
    sessionId: "sid-57",
    segmentType: "mpegts",
    startTime: 0,
    durationSecs: 2823,
    rollingWindowSecs: 180,
    seekMode: "restart",
    audioTracks: [{ index: 0, language: "eng", label: "English", codec: "ac3", channels: 6 }],
    subtitles: [
      {
        subIndex: 26,
        language: "swe",
        label: "Swedish",
        vttUrl: "https://iptv.example.com/stream/subtitle/series/101/26.vtt?exact=1&token=zappatok",
      },
    ],
  });
});

test("parseWebVtt, activeCueAt, and fetchWebVttCues parse and cache subtitle cues", async () => {
  const sample = [
    "WEBVTT",
    "",
    "NOTE comment block",
    "",
    "1",
    "00:01:02,500 --> 00:01:05.000 align:middle",
    "<00:01:02.500><i>Line one</i>",
    "Line two",
    "",
    "01:00.000 --> 01:01.500",
    "Earlier cue",
  ].join("\n");

  const cues = parseWebVtt(sample);
  expect(cues).toEqual([
    { start: 60, end: 61.5, text: "Earlier cue" },
    { start: 62.5, end: 65, text: "<i>Line one</i>\nLine two" },
  ]);
  expect(activeCueAt(cues, 63)).toBe("<i>Line one</i>\nLine two");
  expect(activeCueAt(cues, 65)).toBe("");

  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => sample,
  }));
  vi.stubGlobal("fetch", fetchMock);
  const first = await fetchWebVttCues("https://iptv.example.com/sub.vtt");
  const second = await fetchWebVttCues("https://iptv.example.com/sub.vtt");
  expect(first).toHaveLength(2);
  expect(second).toEqual(first);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  // Empty headers (e.g. 13-byte WEBVTT\n\n) must NEVER be cached so subsequent fetches succeed
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => (call++ === 0 ? "WEBVTT\n\n" : sample),
    })),
  );
  expect(await fetchWebVttCues("https://iptv.example.com/empty-then-full.vtt")).toEqual([]);
  expect(await fetchWebVttCues("https://iptv.example.com/empty-then-full.vtt")).toHaveLength(2);

  expect(
    parseHlsSegmentUrls(
      "#EXTM3U\n#EXTINF:4.0,\nsub_0_00000.vtt\n#EXTINF:4.0,\nsub_0_00001.vtt\n",
      "https://iptv.example.com/api/player/transcode/sid/sub_0.m3u8",
    ),
  ).toEqual([
    "https://iptv.example.com/api/player/transcode/sid/sub_0_00000.vtt",
    "https://iptv.example.com/api/player/transcode/sid/sub_0_00001.vtt",
  ]);
  expect(mergeWebVttCues([{ start: 10, end: 12, text: "B" }], [{ start: 2, end: 4, text: "A" }])).toEqual([
    { start: 2, end: 4, text: "A" },
    { start: 10, end: 12, text: "B" },
  ]);
});
