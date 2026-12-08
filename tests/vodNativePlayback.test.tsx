import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { KEY } from "../src/hooks/useRemote";
import { mountApp, press, settle, XTREAM_SOURCE } from "./support/app";
import { vodProvider } from "./support/vodProvider";

// Real Player + tuner + App. AVPlay state transitions follow Samsung's documented
// API states; this verifies the native handoff, not codecs/provider/TV decoding.
function nativeApi(failVOD = false) {
  let state = "NONE";
  let time = 0;
  const urls: string[] = [];
  const calls: string[] = [];
  let listener: { onerror?: (code: string) => void } | null = null;
  const av = {
    urls,
    calls,
    getState: () => state,
    open: (url: string) => {
      expect(["NONE", "IDLE"]).toContain(state);
      urls.push(url);
      state = "IDLE";
      calls.push("open");
    },
    stop: () => {
      const previous = listener;
      if (state === "PLAYING" && /\/live\//.test(urls[urls.length - 1]))
        setTimeout(() => previous?.onerror?.("PLAYER_ERROR_INVALID_OPERATION"), 1);
      state = "IDLE";
      calls.push("stop");
    },
    close: () => {
      state = "NONE";
      calls.push("close");
    },
    setDisplayRect: vi.fn(),
    setDisplayMethod: vi.fn(),
    setStreamingProperty: () => {
      expect(state).toBe("IDLE");
      if (/\.(mp4|mkv)$/.test(urls[urls.length - 1]))
        throw new DOMException(
          "Adaptive properties unsupported for this engine",
          "NotSupportedError",
        );
    },
    setBufferingParam: () => {
      expect(state).toBe("IDLE");
    },
    setTimeoutForBuffering: vi.fn(),
    setListener: (next: typeof listener) => {
      listener = next;
    },
    prepareAsync: (ok: () => void, fail: (error: unknown) => void) => {
      expect(state).toBe("IDLE");
      calls.push("prepare");
      setTimeout(() => {
        if (failVOD && !/\/live\//.test(urls[urls.length - 1])) {
          fail({ name: "PLAYER_ERROR_INVALID_PARAMETER" });
          return;
        }
        state = "READY";
        ok();
      }, 10);
    },
    play: () => {
      expect(["READY", "PAUSED"]).toContain(state);
      state = "PLAYING";
      calls.push("play");
    },
    pause: () => {
      state = "PAUSED";
    },
    getCurrentTime: () => time,
    getDuration: () => 3600000,
    getTotalTrackInfo: () => [],
    getCurrentStreamInfo: () => [],
    seekTo: (ms: number, ok?: () => void) => {
      time = ms;
      ok?.();
    },
  };
  return av;
}
async function row(label: string) {
  const tile = [...document.querySelectorAll<HTMLButtonElement>(".vod-tile")].find(
    (item) => item.getAttribute("aria-label") === label,
  );
  if (tile) {
    fireEvent.click(tile);
    await settle(100);
    return;
  }
  const el = screen.getAllByText(label).find((item) => item.closest("button"));
  expect(el).toBeTruthy();
  fireEvent.click(el!.closest("button")!);
  await settle(100);
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.getElementById("avplay-surface")?.remove();
});

async function startNative(
  av: ReturnType<typeof nativeApi>,
  grid: boolean,
  kind: string,
  resume: boolean,
) {
  vi.stubGlobal("webapis", { avplay: av });
  localStorage.setItem("zappa.viewMode", grid ? "grid" : "panel");
  await mountApp("", {
    source: XTREAM_SOURCE,
    fetchImplementation: vodProvider(),
    nativePlayer: true,
  });
  await row("TV4");
  expect(av.getState()).toBe("PLAYING");
  if (grid) {
    press(KEY.BACK);
    press(KEY.BACK);
    await settle(100);
    fireEvent.click(
      document.querySelector(kind === "movie" ? ".tile-movies" : ".tile-series")!,
    );
  } else {
    press(KEY.LEFT);
    await settle(100);
    fireEvent.click(
      screen.getAllByRole("button", { name: kind === "movie" ? "Movies" : "Series" }).at(-1)!,
    );
  }
  await settle(100);
  if (!grid) await row(kind === "movie" ? "Cinema" : "Shows");
  await row(kind === "movie" ? "Film A" : "Show B");
  const { useLibrary } = await import("../src/stores/library");
  const item =
    kind === "movie"
      ? Object.values(useLibrary.getState().movieDetails)[0]?.value
      : Object.values(useLibrary.getState().seriesDetails)[0]?.value?.episodes[0];
  expect(item).toBeTruthy();
  if (resume) {
    const { usePersonal } = await import("../src/stores/personal");
    usePersonal.getState().rememberProgress(item!.key, 240, 3600, true);
    await settle(20);
  }
  if (kind === "movie") fireEvent.click(screen.getAllByRole("button", { name: /^(Play|Resume)/ })[0]);
  else if (grid) {
    fireEvent.click(document.querySelector(".sr-ep")!);
    await settle(50);
    const modalBtn = document.querySelector("#view-episode-details button");
    if (modalBtn) fireEvent.click(modalBtn);
  }
  else {
    await row("Season 0");
    await row("Pilot");
  }
  await settle(100);
}

test.each(
  [true, false].flatMap((grid) =>
    ["movie", "episode"].flatMap((kind) =>
      [false, true].map((resume) => ({ grid, kind, resume })),
    ),
  ),
)(
  "real native $kind reaches PLAYING from grid=$grid resume=$resume",
  async ({ grid, kind, resume }) => {
    const av = nativeApi();
    await startNative(av, grid, kind, resume);
    expect(av.urls.at(-1)).toBe(
      `http://provider.example/${kind === "movie" ? "movie/viewer/secret/100" : "series/viewer/secret/201"}.mkv`,
    );
    if (resume) expect(av.getCurrentTime()).toBe(240000);
    expect(av.getState()).toBe("PLAYING");
    expect(document.querySelector(".picture-state.failed")).toBeNull();
  },
);

test.each([13, 10009])(
  "finite native failure shows its safe cause and Go back works with key %s",
  async (key) => {
    const av = nativeApi(true);
    await startNative(av, true, "movie", false);
    await settle(600);
    expect(document.querySelector(".picture-state.failed")).toBeTruthy();
    expect(document.querySelector(".picture-state-code")?.textContent).toBe(
      "prepare/IDLE: PLAYER_ERROR_INVALID_PARAMETER",
    );
    press(key);
    await settle(100);
    expect(document.querySelector(".picture-state.failed")).toBeNull();
    expect(document.querySelector("#view-vod")).toBeTruthy();
    expect(document.querySelector(".vod-tile.focused")).toBeTruthy();
    expect(av.getState()).toBe("NONE");
  },
);

test("native MP4 prepare failure falls back to hls_copy, plays, renders JS WebVTT cues, and cleans up on Stop", async () => {
  const baseFetch = vodProvider();
  const deleted: string[] = [];
  const customFetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.endsWith("/api/player/transcode") && method === "POST") {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          session_id: "mp4-fallback-1",
          playlist_url: "/api/player/transcode/mp4-fallback-1/index.m3u8",
          mode: "hls_copy",
          segment_type: "mpegts",
          start_time: 0,
          duration_secs: 1800,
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
              vtt_url: "/stream/subtitle/movie/101/26.vtt?exact=1",
            },
          ],
        }),
      };
    }
    if (url.includes("/26.vtt")) {
      return {
        ok: true,
        status: 200,
        text: async () => "WEBVTT\n\n00:00:00.000 --> 00:00:10.000\nSvensk textning\n",
      };
    }
    if (url.endsWith("/mp4-fallback-1") && method === "DELETE") {
      deleted.push(url);
      return { ok: true, status: 200, json: async () => ({ status: "stopped" }) };
    }
    if (url.includes("/api/player/transcode/")) {
      return { ok: true, status: 200, json: async () => ({ status: "ok" }) };
    }
    return baseFetch(input);
  });

  const av = nativeApi(false);
  const basePrepare = av.prepareAsync;
  av.prepareAsync = (ok: () => void, fail: (error: unknown) => void) => {
    if (/\.mp4(\?|$)/i.test(av.urls.at(-1) ?? "")) {
      setTimeout(() => fail({ name: "UnknownError", message: "NOT_SUPPORTED_FORMAT" }), 10);
      return;
    }
    basePrepare(ok, fail);
  };

  vi.stubGlobal("webapis", { avplay: av });
  localStorage.setItem("zappa.viewMode", "grid");

  await mountApp("", {
    source: XTREAM_SOURCE,
    fetchImplementation: customFetch as unknown as typeof fetch,
    nativePlayer: true,
  });
  const { useSettings } = await import("../src/stores/settings");
  useSettings.getState().set("preferredSubtitleLanguage", "swe");

  await row("TV4");
  press(KEY.BACK);
  press(KEY.BACK);
  await settle(100);
  fireEvent.click(document.querySelector(".tile-movies")!);
  await settle(100);
  await row("Film B");
  fireEvent.click(screen.getAllByRole("button", { name: /^(Play|Resume)/ })[0]);
  await settle(100);
  await settle(100);
  await settle(300);

  expect(av.urls.at(-1)).toBe(
    "http://provider.example/api/player/transcode/mp4-fallback-1/index.m3u8",
  );
  expect(av.getState()).toBe("PLAYING");
  expect(document.querySelector(".picture-state.failed")).toBeNull();
  expect(document.querySelector(".subtitle-overlay")?.textContent).toContain("Svensk textning");

  press(KEY.STOP);
  await settle(100);
  expect(deleted).toEqual(["http://provider.example/api/player/transcode/mp4-fallback-1"]);
  useSettings.getState().set("preferredSubtitleLanguage", "none");
});
