import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeriesView } from "../src/components/SeriesView";
import { KEY } from "../src/hooks/useRemote";
import type { XtreamEpisode } from "../src/services/xtream";
import { useLibrary } from "../src/stores/library";
import { usePersonal } from "../src/stores/personal";
import { useVodBrowse } from "../src/stores/vodBrowse";
import type { ShapedVodItem } from "../src/workers/vodWorker";
import { press, pressDown, release, settle } from "./support/app";

const MOCK_SERIES: ShapedVodItem = {
  kind: "series",
  name: "Succession",
  skey: "succession",
  key: "s501",
  seriesId: "501",
  logo: "https://img.example/succession.jpg",
  group: "Drama",
  num: 1,
  rating: "8.9",
  year: "2018",
  plot: "The Roy family is known for controlling the biggest media and entertainment company in the world...",
  genre: "Drama",
};

const MOCK_EPISODES: XtreamEpisode[] = [
  {
    key: "ep-101",
    episodeId: "101",
    seriesKey: "s501",
    season: 1,
    number: 1,
    name: "Celebration",
    extension: "mp4",
    durationSeconds: 3600,
  },
  {
    key: "ep-102",
    episodeId: "102",
    seriesKey: "s501",
    season: 1,
    number: 2,
    name: "Shit Show at the Hit Factory",
    extension: "mp4",
    durationSeconds: 3500,
  },
  {
    key: "ep-201",
    episodeId: "201",
    seriesKey: "s501",
    season: 2,
    number: 1,
    name: "The Summer Palace",
    extension: "mp4",
    durationSeconds: 3700,
  },
];

describe("Dedicated Series Episodes Hub (SeriesView)", () => {
  beforeEach(() => {
    useVodBrowse.getState().reset();
    useLibrary.setState({
      seriesDetails: {
        s501: {
          state: "loaded",
          value: {
            key: "s501",
            seriesId: "501",
            categoryKey: "series:Drama",
            name: "Succession",
            logo: "https://img.example/succession.jpg",
            year: "2018",
            rating: "8.9",
            plot: "The Roy family is known for controlling the biggest media and entertainment company...",
            genre: "Drama",
            cast: "Brian Cox, Jeremy Strong",
            episodes: MOCK_EPISODES,
          },
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    usePersonal.setState({ favourites: [], lastPlayed: null, progress: [], watched: [] });
  });

  it("renders left poster, full left-column series metadata, season pills, and episodes (TICKET-2605)", () => {
    useLibrary.setState({
      seriesDetails: {
        s501: {
          ...useLibrary.getState().seriesDetails.s501,
          value: {
            ...useLibrary.getState().seriesDetails.s501.value!,
            director: "Jesse Armstrong",
            releaseDate: "2018-06-03",
            country: "USA",
            age: "TV-MA",
          },
        },
      },
    });
    render(<SeriesView series={MOCK_SERIES} onPlayEpisode={() => {}} onBack={() => {}} />);

    // Left and right titles
    expect(screen.getAllByText("Succession").length).toBeGreaterThan(0);
    expect(screen.getByText("2 seasons")).toBeTruthy();
    expect(screen.getByText("3 episodes")).toBeTruthy();

    // Left-column metadata block below poster
    const leftDetails = document.querySelector(".sr-left .sr-left-details");
    expect(leftDetails).toBeTruthy();
    expect(leftDetails?.textContent).toContain("Overview");
    expect(leftDetails?.textContent).toContain("Roy family");
    expect(leftDetails?.textContent).toContain("Brian Cox, Jeremy Strong");
    expect(leftDetails?.textContent).toContain("Jesse Armstrong");
    expect(leftDetails?.textContent).toContain("2018-06-03");
    expect(leftDetails?.textContent).toContain("USA");
    expect(document.querySelector(".sr-right .sr-plot")).toBeNull();

    // Season pills
    expect(screen.getByRole("button", { name: "Season 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Season 2" })).toBeTruthy();

    // Episode titles in season 1
    expect(screen.getByText("Celebration")).toBeTruthy();
    expect(screen.getByText("Shit Show at the Hit Factory")).toBeTruthy();
  });

  it("switches season when clicking a season button", () => {
    render(<SeriesView series={MOCK_SERIES} onPlayEpisode={() => {}} onBack={() => {}} />);

    // Click Season 2
    fireEvent.click(screen.getByRole("button", { name: "Season 2" }));

    // Season 2 episode should be visible
    expect(screen.getByText("The Summer Palace")).toBeTruthy();
    // Season 1 episode should not be rendered
    expect(screen.queryByText("Celebration")).toBeNull();
  });

  it("navigates remote D-pad up/down across episodes and seasons, and launches episode on OK", () => {
    const onPlay = vi.fn();
    const onBack = vi.fn();

    render(<SeriesView series={MOCK_SERIES} onPlayEpisode={onPlay} onBack={onBack} />);

    // Initial focus starts on first episode (Celebration)
    // Press OK to play
    press(KEY.ENTER);
    expect(onPlay).toHaveBeenCalledWith(MOCK_EPISODES[0]);

    // Press Down to move to episode 2
    press(KEY.DOWN);
    press(KEY.ENTER);
    expect(onPlay).toHaveBeenCalledWith(MOCK_EPISODES[1]);

    // Press Up twice to move up to Season pills
    press(KEY.UP);
    press(KEY.UP);
    expect(document.querySelector(".sr-season.focused")).toBeTruthy();

    // Press Right to switch to Season 2
    press(KEY.RIGHT);
    expect(screen.getByText("The Summer Palace")).toBeTruthy();

    // Press Return to go back
    press(KEY.BACK);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders episode thumbnail, overview, rating, number, runtime, resolution, and container per row", () => {
    useLibrary.setState({
      seriesDetails: {
        s501: {
          ...useLibrary.getState().seriesDetails.s501,
          value: {
            ...useLibrary.getState().seriesDetails.s501.value!,
            episodes: [
              {
                key: "ep-101",
                episodeId: "101",
                seriesKey: "s501",
                season: 1,
                number: 1,
                name: "Celebration",
                extension: "mkv",
                logo: "https://img.example/ep101.jpg",
                durationSeconds: 3600,
                plot: "Logan announces an unexpected twist at his 80th birthday.",
                rating: "8.7",
                videoResolution: "1920×1080",
              },
              {
                key: "ep-102",
                episodeId: "102",
                seriesKey: "s501",
                season: 1,
                number: 2,
                name: "Fallback Still",
                extension: "mp4",
                durationSeconds: 2700,
              },
            ],
          },
        },
      },
    });

    render(<SeriesView series={MOCK_SERIES} onPlayEpisode={() => {}} onBack={() => {}} />);

    const firstRow = document.querySelector('[data-episode-key="ep-101"]');
    expect(firstRow).toBeTruthy();
    const img = firstRow?.querySelector<HTMLImageElement>(".sr-ep-thumb-img");
    expect(img?.getAttribute("src")).toBe("https://img.example/ep101.jpg");
    expect(firstRow?.querySelector(".sr-ep-num")?.textContent).toBe("E1");
    expect(firstRow?.querySelector(".sr-ep-overview")?.textContent).toContain(
      "Logan announces an unexpected twist",
    );
    expect(firstRow?.querySelector(".sr-ep-rating")?.textContent).toContain("8.7");
    expect(firstRow?.textContent).toContain("60 min");
    expect(firstRow?.textContent).toContain("1920×1080");
    expect(firstRow?.querySelector(".sr-ep-container")?.textContent).toBe("MKV");

    const secondRow = document.querySelector('[data-episode-key="ep-102"]');
    expect(secondRow?.querySelector(".sr-ep-num")?.textContent).toBe("E2");
    expect(secondRow?.querySelector(".sr-ep-container")?.textContent).toBe("MP4");
    expect(secondRow?.querySelector(".sr-ep-thumb-img")?.getAttribute("src")).toBe(
      "https://img.example/succession.jpg",
    );
  });

  it("opens watched toggle dialog on long-press OK and marks or unmarks episode as watched", async () => {
    vi.useFakeTimers();
    const onPlay = vi.fn();
    usePersonal.setState({ watched: [], progress: [] });

    render(<SeriesView series={MOCK_SERIES} onPlayEpisode={onPlay} onBack={() => {}} />);

    // Hold OK on focused episode 1 (Celebration) -> opens Mark as watched dialog
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);

    expect(onPlay).not.toHaveBeenCalled();
    const markDialog = screen.getByRole("dialog", { name: "Mark as watched" });
    expect(markDialog.textContent).toContain("Celebration");

    // Cancel via BACK keeps episode unwatched
    press(KEY.BACK);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(usePersonal.getState().isWatched("ep-101")).toBe(false);

    // Long-press OK again and confirm -> marks watched and displays ✓ Watched
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);
    fireEvent.click(screen.getByRole("button", { name: "Mark as watched" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(usePersonal.getState().isWatched("ep-101")).toBe(true);
    expect(document.querySelector('[data-episode-key="ep-101"]')?.textContent).toContain(
      "✓ Watched",
    );

    // Long-press OK again on watched episode -> opens Mark as unwatched dialog and clears watched status
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);
    expect(screen.getByRole("dialog", { name: "Mark as unwatched" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mark as unwatched" }));
    expect(usePersonal.getState().isWatched("ep-101")).toBe(false);
    expect(document.querySelector('[data-episode-key="ep-101"]')?.textContent).not.toContain(
      "✓ Watched",
    );

    vi.useRealTimers();
  });

  it("renders Now Playing pill with play SVG icon matching grid view toolbar", () => {
    const onResume = vi.fn();
    render(
      <SeriesView
        series={MOCK_SERIES}
        onPlayEpisode={() => {}}
        onBack={() => {}}
        onResumePlayback={onResume}
        nowPlayingTitle="Breaking Bad S01E01"
      />,
    );

    const btn = document.querySelector(".sr-actions .sr-now-playing");
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute("data-tool")).toBe("nowPlaying");
    expect(btn?.querySelector(".icon-play")).toBeTruthy();
    expect(btn?.querySelector(".now-playing-label")?.textContent).toBe("Breaking Bad S01E01");
  });
});
