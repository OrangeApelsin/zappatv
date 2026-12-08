import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VodView } from "../src/components/VodView";
import { KEY } from "../src/hooks/useRemote";
import { useLibrary } from "../src/stores/library";
import { useSettings } from "../src/stores/settings";
import { useVodBrowse } from "../src/stores/vodBrowse";
import type { ShapedVodItem } from "../workers/vodWorker";
import { press, pressDown, release, settle } from "./support/app";

const MOCK_MOVIES: ShapedVodItem[] = [
  {
    kind: "movie",
    name: "Avatar",
    skey: "avatar",
    key: "v1",
    streamId: "1",
    logo: "https://img.example/avatar.jpg",
    group: "Sci-Fi",
    num: 1,
    rating: "7.9",
    year: "2009",
    added: 100,
  },
  {
    kind: "movie",
    name: "Batman Begins",
    skey: "batman begins",
    key: "v2",
    streamId: "2",
    logo: "https://img.example/batman.jpg",
    group: "Action",
    num: 2,
    rating: "8.2",
    year: "2005",
    added: 200,
  },
  {
    kind: "movie",
    name: "Casablanca",
    skey: "casablanca",
    key: "v3",
    streamId: "3",
    logo: "https://img.example/casa.jpg",
    group: "Classic",
    num: 3,
    rating: "8.5",
    year: "1942",
    added: 300,
  },
  {
    kind: "movie",
    name: "Dune",
    skey: "dune",
    key: "v4",
    streamId: "4",
    logo: "https://img.example/dune.jpg",
    group: "Sci-Fi",
    num: 4,
    rating: "8.0",
    year: "2021",
    added: 400,
  },
  {
    kind: "movie",
    name: "Elf",
    skey: "elf",
    key: "v5",
    streamId: "5",
    logo: "https://img.example/elf.jpg",
    group: "Comedy",
    num: 5,
    rating: "7.1",
    year: "2003",
    added: 500,
  },
  {
    kind: "movie",
    name: "Fight Club",
    skey: "fight club",
    key: "v6",
    streamId: "6",
    logo: "https://img.example/fight.jpg",
    group: "Drama",
    num: 6,
    rating: "8.8",
    year: "1999",
    added: 600,
  },
  {
    kind: "movie",
    name: "Gladiator",
    skey: "gladiator",
    key: "v7",
    streamId: "7",
    logo: "https://img.example/glad.jpg",
    group: "Action",
    num: 7,
    rating: "8.5",
    year: "2000",
    added: 700,
  },
];
afterEach(() => {
  cleanup();
  useSettings.setState({ locale: "en" });
});

describe("Fullscreen VOD Poster Grid & Category Navigation (VodView)", () => {
  beforeEach(() => {
    useVodBrowse.getState().reset();
    useLibrary.setState({
      catalogs: {},
      vodItems: MOCK_MOVIES,
      vodGroups: [
        { id: "Action", name: "Action", count: 2 },
        { id: "Sci-Fi", name: "Sci-Fi", count: 2 },
      ],
      catalogProgress: {
        ...useLibrary.getState().catalogProgress,
        movie: {
          kind: "movie",
          state: "loaded",
          phase: "ready",
          percent: 100,
          loaded: 7,
          total: 7,
        },
      },
    });
  });

  it("mirrors category/grid movement and poster columns in Arabic", () => {
    useSettings.setState({ locale: "ar" });
    render(<VodView onPlayMovie={() => {}} onOpenSeries={() => {}} onBack={() => {}} />);
    const labels = [...document.querySelectorAll(".vod-tab")].map(
      (button) => button.textContent,
    );
    expect(new Set(labels).size).toBe(5);
    expect((document.querySelector(".vod-tile") as HTMLElement).style.right).toBe("8px");
    expect(document.querySelector(".vod-cat.focused")).toBeTruthy();
    press(KEY.LEFT);
    expect(document.querySelector(".vod-tile.focused")?.getAttribute("data-media-key")).toBe(
      "v1",
    );
    press(KEY.LEFT);
    expect(document.querySelector(".vod-tile.focused")?.getAttribute("data-media-key")).toBe(
      "v2",
    );
    press(KEY.RIGHT);
    expect(document.querySelector(".vod-tile.focused")?.getAttribute("data-media-key")).toBe(
      "v1",
    );
    press(KEY.RIGHT);
    expect(document.querySelector(".vod-cat.focused")).toBeTruthy();
    press(KEY.LEFT);
    expect(document.querySelector(".vod-tile.focused")).toBeTruthy();
  });

  it("renders movies grid with 6 columns, category rail, and detail preview", () => {
    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Movies" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Series" })).toBeTruthy();
    expect(screen.getAllByText("All Movies").length).toBeGreaterThan(0);

    // Check titles rendered in grid / header
    expect(screen.getAllByText("Gladiator").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Fight Club").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Avatar").length).toBeGreaterThan(0);
  });

  it("navigates remote D-pad between Grid, Categories, and Alphabet rail", () => {
    const onPlay = vi.fn();
    const onBack = vi.fn();

    render(
      <VodView
        initialKind="movie"
        onPlayMovie={onPlay}
        onOpenSeries={() => {}}
        onBack={onBack}
      />,
    );

    // Initial focus starts on "All Movies" category, not an individual movie tile
    expect(document.querySelector(".vod-cat.focused")?.textContent).toContain("All Movies");
    expect(document.querySelector(".vod-tile.focused")).toBeNull();

    // Press Right to move from Categories into Grid
    press(KEY.RIGHT);
    expect(document.querySelector(".vod-tile.focused")).toBeTruthy();

    // Press Left to return to Categories
    press(KEY.LEFT);
    expect(document.querySelector(".vod-cat.focused")).toBeTruthy();

    // Press Right to return to Grid and OK on focused movie
    press(KEY.RIGHT);
    expect(document.querySelector(".vod-tile.focused")).toBeTruthy();
    press(KEY.ENTER);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("cycles sort modes on Yellow key press", () => {
    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
      />,
    );

    expect(screen.getAllByText(/Sort: Alphabetically/).length).toBeGreaterThan(0);

    press(KEY.YELLOW);
    expect(screen.getAllByText(/Sort: Year/).length).toBeGreaterThan(0);

    press(KEY.YELLOW);
    expect(screen.getAllByText(/Sort: Rating/).length).toBeGreaterThan(0);

    press(KEY.YELLOW);
    expect(screen.getAllByText(/Sort: Provider/).length).toBeGreaterThan(0);
  });

  it("jumps to alphabet letter on selection", () => {
    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
      />,
    );

    // Click 'B' in alphabet rail
    const alphabetLetters = [...document.querySelectorAll(".vod-az b")];
    const letterB = alphabetLetters.find((el) => el.textContent === "B");
    expect(letterB).toBeTruthy();
    fireEvent.click(letterB!);

    // Grid should jump to Batman Begins
    const detailTitle = document.querySelector(".vod-title");
    expect(detailTitle?.textContent).toBe("Batman Begins");
  });

  it("places Now Playing button last in top toolbar when playback is active", () => {
    const onResumePlayback = vi.fn();
    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
        onResumePlayback={onResumePlayback}
      />,
    );

    const tabs = [...document.querySelectorAll(".vod-tab")];
    expect(tabs.length).toBe(6);
    expect(tabs[tabs.length - 1]?.getAttribute("data-tool")).toBe("nowPlaying");
    fireEvent.click(tabs[tabs.length - 1]!);
    expect(onResumePlayback).toHaveBeenCalledTimes(1);
  });

  it("renders icons on top bar buttons and Favourites/Resume groups, and merges local + provider favourites (TICKET-2603)", async () => {
    const { usePersonal } = await import("../src/stores/personal");
    const { CatalogIndex } = await import("../src/services/catalogIndex");
    const { isProviderFavouriteGroupName } = await import("../src/services/vodAdapters");

    expect(isProviderFavouriteGroupName("Favorites")).toBe(true);
    expect(isProviderFavouriteGroupName("★ Favourite")).toBe(true);
    expect(isProviderFavouriteGroupName("Favoriter")).toBe(true);
    expect(isProviderFavouriteGroupName("Mina favoritfilmer")).toBe(true);
    expect(isProviderFavouriteGroupName("Action")).toBe(false);

    const index = new CatalogIndex("pl-1", "movie", [
      { id: "fav-en", name: "Favorites", count: 2 },
      { id: "fav-sv", name: "Mina Favoriter", count: 1 },
      { id: "action", name: "Action", count: 1 },
    ]);
    index.add([
      { ...MOCK_MOVIES[0], categoryId: "fav-en", group: "Favorites" },
      { ...MOCK_MOVIES[1], categoryId: "fav-en", group: "Favorites" },
      { ...MOCK_MOVIES[2], categoryId: "fav-sv", group: "Mina Favoriter" },
      { ...MOCK_MOVIES[3], categoryId: "action", group: "Action" },
    ]);
    await index.finish(new AbortController().signal);

    usePersonal.setState({
      favourites: [
        {
          itemKey: "xtream:pl-1:movie:1", // Same as MOCK_MOVIES[0] -> deduplicated
          playlistId: "pl-1",
          kind: "movie",
          providerId: "1",
          categoryKey: "movie:fav-en",
          name: "Avatar",
          logo: "",
        },
        {
          itemKey: "xtream:pl-1:movie:4", // MOCK_MOVIES[3] from Action -> added to combined
          playlistId: "pl-1",
          kind: "movie",
          providerId: "4",
          categoryKey: "movie:action",
          name: "Dune",
          logo: "",
        },
      ],
    });
    useLibrary.setState({
      catalogs: { movie: index },
      vodGroups: index.groups,
    });

    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
        onResumePlayback={() => {}}
      />,
    );

    // Top bar icons present on all 6 buttons
    const tabs = [...document.querySelectorAll(".vod-tab")];
    expect(tabs.every((tab) => tab.querySelector("svg.icon"))).toBe(true);

    // Left menu icons for Favourites and Resume, and provider favourite groups are suppressed
    const cats = [...document.querySelectorAll(".vod-cat")];
    const catNames = cats.map((el) => el.querySelector(".vod-cat-name")?.textContent);
    expect(catNames).toEqual(["All Movies", "Favourites", "Resume", "Action"]);
    expect(cats[1]?.querySelector(".vod-cat-icon .icon-star")).toBeTruthy();
    expect(cats[2]?.querySelector(".vod-cat-icon .icon-resume")).toBeTruthy();
    expect(cats[1]?.querySelector(".vod-cat-count")?.textContent).toBe("4");

    // Clicking Favourites displays all 4 deduplicated movies
    fireEvent.click(cats[1]!);
    const titles = [...document.querySelectorAll(".vod-tile .vod-name")].map((el) => el.textContent);
    expect(titles.sort()).toEqual(["Avatar", "Batman Begins", "Casablanca", "Dune"]);
  });

  it("removes top-right favourite hint and opens confirmation dialog on poster long-press OK without opening details (TICKET-2613)", async () => {
    vi.useFakeTimers();
    const { usePersonal } = await import("../src/stores/personal");
    usePersonal.setState({ favourites: [] });
    const onPlayMovie = vi.fn();
    const onOpenSeries = vi.fn();

    render(
      <VodView
        initialKind="movie"
        onPlayMovie={onPlayMovie}
        onOpenSeries={onOpenSeries}
        onBack={() => {}}
      />,
    );

    expect(document.querySelector(".vod-favourite-hint")).toBeNull();

    // Move focus from All Movies to the first movie poster, then long-press OK -> opens Confirm dialog
    press(KEY.RIGHT);
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);

    expect(onPlayMovie).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Avatar");

    // Cancel via BACK leaves favourites unchanged
    press(KEY.BACK);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(usePersonal.getState().favourites).toHaveLength(0);

    // Long-press OK again and confirm -> adds to favourites
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);
    fireEvent.click(screen.getByRole("button", { name: "Add favourite" }));
    expect(usePersonal.getState().favourites).toHaveLength(1);

    // Works identically for series posters
    cleanup();
    const seriesItems: ShapedVodItem[] = [
      {
        kind: "series",
        name: "Severance",
        skey: "severance",
        key: "xtream:pl-1:series:55",
        seriesId: "55",
        logo: "",
        group: "Drama",
        num: 1,
      },
    ];
    useLibrary.setState({
      seriesItems,
      seriesGroups: [{ id: "Drama", name: "Drama", count: 1 }],
      catalogProgress: {
        ...useLibrary.getState().catalogProgress,
        series: {
          ...useLibrary.getState().catalogProgress.series,
          state: "loaded",
          phase: "ready",
        },
      },
    });
    render(
      <VodView
        initialKind="series"
        onPlayMovie={onPlayMovie}
        onOpenSeries={onOpenSeries}
        onBack={() => {}}
      />,
    );
    expect(document.querySelector(".vod-cat.focused")?.textContent).toContain("All Series");
    press(KEY.RIGHT);
    pressDown(KEY.ENTER);
    await settle(500);
    release(KEY.ENTER);
    expect(onOpenSeries).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog").textContent).toContain("Severance");
    fireEvent.click(screen.getByRole("button", { name: "Add favourite" }));
    expect(usePersonal.getState().favourites.some((f) => f.kind === "series")).toBe(true);
    vi.useRealTimers();
  });

  it("supports Alphabetically (default), Provider, Year, and Rating sort options with dynamic asc/desc arrows (TICKET-2614)", () => {
    render(
      <VodView
        initialKind="movie"
        onPlayMovie={() => {}}
        onOpenSeries={() => {}}
        onBack={() => {}}
      />,
    );

    const sortBar = document.querySelector(".vod-sort-bar");
    expect(sortBar).toBeTruthy();
    const btns = [...document.querySelectorAll(".vod-sort-btn")];
    expect(btns.map((b) => b.textContent)).toEqual(["Alphabetically", "Provider", "Year", "Rating"]);

    // Default: Alphabetically asc -> Avatar first, Gladiator last
    expect(btns[0]?.getAttribute("data-sort-dir")).toBe("asc");
    expect(btns[0]?.querySelector(".icon-arrowUp")).toBeTruthy();
    const firstOrder = [...document.querySelectorAll(".vod-tile .vod-name")].map(
      (el) => el.textContent,
    );
    expect(firstOrder[0]).toBe("Avatar");
    expect(firstOrder[1]).toBe("Batman Begins");

    // Clicking active Alphabetically toggles to desc -> Gladiator first
    fireEvent.click(btns[0]!);
    expect(btns[0]?.getAttribute("data-sort-dir")).toBe("desc");
    expect(btns[0]?.querySelector(".icon-arrowDown")).toBeTruthy();
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Gladiator");

    // Rating -> Fight Club (8.8) first on desc, toggle -> Elf (7.1) first on asc
    fireEvent.click(btns[3]!);
    expect(btns[3]?.getAttribute("data-sort-dir")).toBe("desc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Fight Club");
    fireEvent.click(btns[3]!);
    expect(btns[3]?.getAttribute("data-sort-dir")).toBe("asc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Elf");

    // Year -> Dune (2021) first on desc, toggle -> Casablanca (1942) first on asc
    fireEvent.click(btns[2]!);
    expect(btns[2]?.getAttribute("data-sort-dir")).toBe("desc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Dune");
    fireEvent.click(btns[2]!);
    expect(btns[2]?.getAttribute("data-sort-dir")).toBe("asc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Casablanca");

    // Provider -> default provider sequence asc (Avatar num 1) / desc (Gladiator num 7)
    fireEvent.click(btns[1]!);
    expect(btns[1]?.getAttribute("data-sort-dir")).toBe("asc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Avatar");
    fireEvent.click(btns[1]!);
    expect(btns[1]?.getAttribute("data-sort-dir")).toBe("desc");
    expect(document.querySelector(".vod-tile .vod-name")?.textContent).toBe("Gladiator");
  });
});
