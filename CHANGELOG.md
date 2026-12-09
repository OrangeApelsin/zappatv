# Changelog

Notable changes, newest first, in the format of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.4.5] - 2026-12-09

### Improved

- **Seamless Live TV Timeline-Reset Recovery (`TICKET-2705`)**: Updated `useTuner` so clean server-initiated live `ended` events from `stream_proxy` keep `busy` and retune seamlessly after `250ms` without raising the fault card or consuming the 3-retries-per-5-minute error budget when playback stayed healthy (`>= 5s`), while escalating rapid back-to-back `< 3s` loops without recovery to bounded `STREAM_ENDED` backoff.

### Fixed

- **Live Decoder Health Monitoring (`TICKET-2705`)**: Extended `watchProgress()` in `src/services/player.ts` during active live Tizen AVPlay playback to detect frozen video frames (`TOTAL_FRAMES` stopping for `12s` after advancing) or unexpected `AUDIO` track disappearance (`12s` while `VIDEO` continues) even when `getCurrentTime()` keeps ticking, while ignoring audio-only radio streams, static frame counters, and brief buffering.

## [1.4.4] - 2026-12-08

### Added

- **VOD Transcode Restart-on-Seek, Audio Track Enrichment & Segmented WebVTT Fallback (`TICKET-2704`)**: Updated `/api/player/transcode` (`hls_copy`) integration to track global playback offsets and full media durations (`baseOffsetSeconds` + `duration_secs`), debounce (`400ms`) restart-on-seek via `DELETE` + `POST` (`start_time`), send `preserve_languages` (`sv`/`swe`/`en`/`eng`/`ar`/`ara`), enrich audio track codec/channel labels (`AC3 5.1`, `ec3`), raise `.m3u8` finite buffer to `16s`, and sync JS WebVTT cues from segmented `sub_k.m3u8` / `.vtt` playlists into `<SubtitleRenderer>` when Tizen AVPlay reports missing or unusable `TEXT` tracks.

### Changed

- **VOD Entry Category Focus (`TICKET-2704`)**: Entering Movies or Series now focuses `All Movies` / `All Series` in the category rail instead of the first individual poster tile, while preserving item focus when returning from movie details or playback.

### Fixed

- **Long-Playback WebVTT Segment Wrap Continuity (`TICKET-2704`)**: Keyed segmented `sub_k.m3u8` fetches by `#EXT-X-MEDIA-SEQUENCE` + URL and bypassed browser HTTP caching (`cache: "no-store"`) so subtitles continue updating seamlessly past FFmpeg `-segment_wrap` filename reuse (~5 minutes).
- **Native AVPlay Error Classification (`TICKET-2704`)**: Surfacing specific `NOT_SUPPORTED_FORMAT` / numeric native error codes over generic `UnknownError` tokens so container failures trigger `hls_copy` fallback reliably.

## [1.4.3] - 2026-12-07

### Added

- **Dedicated Subtitles Settings Page & Live Preview (`TICKET-2703`)**: Moved all subtitle settings (`preferredSubtitleLanguage`, size, color, backdrop, backdrop width, shadow/edge, text justification, horizontal position, and vertical position) into a dedicated `Subtitles` section in Settings with a live two-line subtitle preview card.
- **Expanded Subtitle Styling & Placement (`TICKET-2703`)**: Added 5 text colors (`White`, `Cream`, `Yellow`, `Cyan`, `Green`), 5 backdrops (`None`, `Dim`, `Translucent Box`, `Theme Glass`, `Solid Black`), backdrop width options (`Fit text` and `30%`–`60%` with automatic 2-row-max widening), 5 shadow/edge modes (`None`, `Drop Shadow`, `Outline`, `Heavy Outline`, `Raised`), independent text justification (`Center`, `Left`, `Right`, `Auto`), and horizontal screen placement (`Left`, `Center`, `Right`), plus load-time migration for legacy `subtitleStyle` preferences.

## [1.4.2] - 2026-12-03

### Changed

- **Compact OSD Pill Labels & Tighter Stepper Arrows (`TICKET-2702`)**: Renamed English OSD subtitles label to `"Subs"` (`src/services/locale.ts`) and Swedish OSD labels to `"Text"` and `"Bild"` (`src/locales/sv.ts`), tightened `.pb-pill.pb-choice` arrow spacing around track values, and compacted OSD pill padding and gaps so all four pills (Audio, Subs, Aspect, Series) fit on a single row.

## [1.4.1] - 2026-12-03

### Added

- **Rich Episode Metadata & Thumbnails (`TICKET-2701`)**: Extended `loadXtreamSeriesDetail` to parse episode overview (`plot`/`overview`/`description`), rating, release date, resolution, video/audio codecs, and multiple thumbnail field fallbacks, plus immediate `loadSeries` refresh when cached episode entries lack those fields.
- **Long-Press `OK` Episode Watched Toggle (`TICKET-2701`)**: Added `unmarkWatched` to `usePersonal` and long-press `OK` confirmation dialogs on episode rows (`Confirm` dialog in EN/SV/AR) to mark or unmark episodes as watched.

### Changed

- **Full-Width Flat Delimited Episode List (`TICKET-2701`)**: Expanded the Series Detail episode scroller to span the full width of the right column with flat rows separated by `1px` bottom delimiters (`EPISODE_ROW_HEIGHT = 148`, `EPISODE_ROW_GAP = 0`), showing 16:9 episode thumbnail (with play icon fallback), `E#` episode number, title, watched/resume badge, 2-line overview, rating, runtime, resolution, and uppercase container badge.
- **Series `Now Playing` Pill Parity (`TICKET-2701`)**: Aligned `.sr-now-playing` with the grid view toolbar pill by adding the gold `play` SVG icon and matching `260–460px` pill sizing.
- **Repository Identity Sync (`zappatv-tizen`)**: Updated `AGENTS.md`, `REPO_URL` in `src/meta.ts`, `public/repo-qr.svg`, release/screenshot scripts, and npm package metadata to `dany/zappatv-tizen` while preserving Tizen widget identity (`ZappaTV002.ZappaTV`).

## [1.4.0] - 2026-12-02

### Added

- **Reely Midnight & Reely Magenta Themes (`TICKET-2601`, `TICKET-2609`)**: Added Reely Midnight (`#5EEAD4` focus accent) and Reely Magenta (`#F472B6` focus accent) themes alongside Aqua Translucent, with Settings Appearance selection and unified translucent hover/focus overlays.
- **Theme-Driven Colorful Icons (`TICKET-2610`)**: Applied theme-aware semantic accent colors across navigation, VOD, Series, OSD, and Settings icons without solid-fill focus inversion.
- **VOD Grid Sorting Bar & Numeric-First Sorting (`TICKET-2614`, `TICKET-2616`)**: Added Alphabetically, Provider, Year, and Rating sort pills with dynamic ascending/descending arrows, numeric-first (`#`) alphabetical sorting, and `#` moved to the top of the alphabet jump rail.
- **Poster Long-Press Favourite Toggle (`TICKET-2613`)**: Added long-press `OK` on VOD posters to confirm adding/removing favourites, merged local and provider favourites, and removed the top-right favourite hint clutter.
- **Expanded Movie & Series Metadata (`TICKET-2604`, `TICKET-2605`, `TICKET-2611`, `TICKET-2616`)**: Parsed full provider movie and series details (plot, cast, director, genre, rating, year, runtime) into an OSD-matching glassmorphism Movie Details modal and full left-column Series Details view.
- **Locked Arrow Choice Steppers in Settings & OSD (`TICKET-2602`, `TICKET-2616`)**: Converted Settings `Choice` controls and Live TV / VOD OSD Audio and Subtitles controls into arrow steppers (`OK` enters/exits stepping mode, `Left`/`Right` steps values) with an explicit `None` subtitle option and a Screensaver `Off` setting.

### Changed

- **Muted Translucent Focus Overlays & Light Control Surfaces (`TICKET-2615`, `TICKET-2616`)**: Unified non-home buttons, pills, tabs, dialogs, and resume modals with light resting surfaces (`--control-surface`) and 26–28% translucent focus overlays (`--hover-overlay-bg`), while Settings `Choice` steppers highlight arrows cleanly without background overlays.
- **Compact Playback OSD & VOD Poster (`TICKET-2616`)**: Tightened Live TV and VOD playback banners, removed bottom key-guide clutter, added vertical 2:3 movie/series posters to VOD OSD, and converted VOD transport controls to pure icon buttons paired with a right-aligned action label.
- **Standalone Up Next Thumbnail (`TICKET-2606`, `TICKET-2616`)**: Redesigned the Up Next prompt into a clean standalone 16:9 episode thumbnail with centered countdown ring (`OK` plays now, `Return` dismisses) and calibrated resume/seen thresholds (`>3m` start / `<10%` remaining).
- **Series Detail Top-Row Pill Parity (`TICKET-2616`)**: Aligned Series detail top-row pills and far-right Now Playing marquee styling with the VOD grid toolbar.
- **Tizen 5.0 & 5.5 Release Scope (`TICKET-2600`)**: Restricted CI and release WGT packaging to verified Tizen 5.0 and 5.5 targets (unsigned for Apps2Samsung).

### Fixed

- **Movie Details Modal Height & Metadata Backfill (`TICKET-2611`, `TICKET-2616`)**: Fixed Chromium 63 flexbox height collapse in the Movie Details modal, added immediate catalog fallback display, and triggered background refresh when cached movie entries lack plot/cast/director fields.
- **VOD Toolbar Spacing & Layout Parity (`TICKET-2612`, `TICKET-2608`)**: Fixed Chromium 63 `.no-flex-gap` spacing across VOD toolbars, modals, and OSD transport rows, and preserved provider descending sort order in `CatalogIndex`.

## [1.3.0] - 2026-11-16

### Added

- Opt-in HTTPS relay setup and Smart Remote through IPTV Manager, with native outbound WebSocket and bounded polling fallback on Tizen 5.0+.
- Relay URL configuration, QR/manual pairing, localized connection diagnostics, retry and cancellation in English, Swedish and Arabic.
- Persistent relay ownership, suspend/resume handling, fenced reconnects and command expiry without replaying stale input.
- Versioned IPTV Manager relay contract and a real HTTPS packaged-client integration check using disposable registrations.

### Fixed

- Restore the Samsung WebAPI startup loader and handle unavailable network interfaces without ending discovery prematurely.
- Preserve phone credentials when a queued command expires and restore focus when cancelling pairing.
- Account for connection round-trip uncertainty when checking relay deadlines, while expiring dispatch conservatively.

Candidate only until owner acceptance of the exact Tizen 5 package. Packages retain application identity and data and remain unsigned for Apps2Samsung.

## [1.1] - 2026-11-15

### Added

- **Subtitle HTML/CSS Formatting (`TICKET-2301`)**: Built dedicated `SubtitleRenderer` that interprets HTML and CSS markup in subtitle cues. Converts `<br>` to clean line breaks and formats `<b>`/`<strong>` (bold), `<i>`/`<em>` (italics), and `<font color="...">` (colored spans), while stripping unhandled tags so raw markup never leaks onto the picture.
- **"Original" Screen Fit Option & Default (`TICKET-2303`)**: Added `"original"` screen fit mode preserving native untouched broadcast geometry without scaling or zoom distortion via AVPlay letterbox, and configured it as the application default.
- **Minimalist "Up Next" Corner Card + Circular Progress Ring (`TICKET-2308`)**: Replaced the countdown overlay with a sleek 480px bottom-right preview card anchored in the TV title-safe area (`bottom: 64px; right: 72px;`). Features a 16:9 episode thumbnail with dark scrim, centered 56×56 SVG progress ring ($r=24$, circumference $\approx 150.8$) animated proportionally each second with tabular-nums countdown, clamped episode title, and close button. GPU-composited for Tizen 5.0 without `backdrop-filter: blur()`.
- **Grid View "Now Playing" Title Display with Horizontal Marquee (`TICKET-2307`)**: The "Now Playing" toolbar button in VOD and tile grid views now displays the currently playing media title, with smooth CSS horizontal marquee scrolling on long titles while preserving locked button geometry.

### Changed

- **VOD Startup Caching & Incremental Sync Optimization in `zappa-vod` (`TICKET-2302`)**: Enforced a strict cache-first startup strategy using the dedicated 200MB IndexedDB database (`zappa-vod`). Catalogs hydrate in $<300$ms on cold boot before network requests, and background sync leverages timestamps and catalog versions (`action=get_vod_version` / `/api/vod/version`) to skip redundant full-catalog re-downloads.
- **Settings About QR-Code & Repository Target (`TICKET-2305`)**: Updated QR code and repository links across the About page in Settings to target `https://git.halvmj.uk/dany/zappatv`.
- **Modernized Authentic Screenshots (`TICKET-2309`)**: Refreshed all 10 high-resolution application screenshots in `README.md` and `screenshots/` representing the current Zappa TV Aqua translucent interface.

### Performance

- **Zero-Delay Home Card Navigation (`TICKET-2306`)**: Eliminated main-thread lag when pressing cards on the Start Page to transition into Movie or Series grid views through category pre-warming and $O(1)$ resume key matching, matching Live TV's instant 0ms transition.

### Fixed

- **Remote Access LAN Resolution (`TICKET-2304`)**: Resolved false-positive *"Remote setup is unavailable on this network"* error when opening Remote Access in Settings by supporting active Wi-Fi, Ethernet, and CGNAT interface detection on Samsung Tizen TVs.

## [1.0] - 2026-11-14

### Added

- **Dedicated 200MB Persistent VOD Storage (`zappa-vod`)**: Implemented a separate, dedicated IndexedDB database (`zappa-vod`) for movie and series catalogs and metadata, strictly isolated from the 24MB Live TV logo and EPG cache (`openiptv`). Ensures instant cache-first cold start (<300ms) with zero eviction of live channel logos, paired with a 15-minute throttled background version check (`GET /api/vod/version` / `action=get_vod_version`).
- **Up Next Autoplay with Calibrated Timing Buffer**: Smart episode transition countdown overlay (`Off`, `10s`, `15s`, `20s`, `30s`) starting at `setting + 1s` before episode end. The countdown counts down the configured duration to leave exactly 1s of current episode when reaching zero, ensuring uninterrupted playback and seamless stream handover across episodes and seasons. Remote navigation is strictly isolated (`Return` dismisses staying in fullscreen, arrows block OSD).
- **Bare Fullscreen Progressive Seek**: Direct Left/Right seek stepping (`10s` -> `30s` -> `1m` -> `5m` -> `10m`) at bare picture playback is isolated strictly to a transient preview badge without raising the OSD playback banner or moving the scrubber timeline.
- **Smart Previous Transport Logic**: In VOD playback, pressing Previous when playback position exceeds 60 seconds restarts the current item to `0:00`; pressing Previous within the first 60 seconds navigates to the previous episode.
- **Crimson Stop Transport Button**: Added a dedicated, high-contrast crimson Stop button to the VOD playback transport controls for immediate return to the parent navigation view.
- **Modern Aqua Glassmorphism Modal Styling**: Movie Details and Series Resume modals feature dark aqua glassmorphism pills (`.vod-btn`), standard 14px vertical button spacing, and expanded button widths for non-wrapping localized text in English, Swedish, and Arabic.
- **Parental PIN Lock Toggle**: 4-digit parental security slider toggle with persistent lock state across TV sessions.
- **Configurable Screensaver Idle Timeouts**: Added configurable screensaver delays (`1m`, `3m`, `5m`, `10m`) to prevent OLED/QLED burn-in during pauses.
- **Live TV OSD Channel Numbers Toggle**: Configurable setting (`settings.showChannelNumbers`) to show or hide numeric channel identifiers in the Live TV playback banner.
- **IPTV Manager Default Placeholder**: Clean URL input experience in Setup and Onboarding displaying default server address as HTML placeholder rather than prefilled text.
- **AssisTV Adaptive Channel Tile Grid & Skewed Ribbon**: 4–6 column adaptive tile grid with real-time EPG progress bars, channel badges, centered logos, and skewed group ribbon (`HomeTileGrid.tsx`).
- **Side-by-Side Translucent Channel List & 7-Day EPG Schedule**: Dual-column overlay (`ChannelEpgPanel.tsx`) preserving live broadcast visibility on the right third of the screen with replay catch-up indicators.
- **Hardware Multi-Audio & Subtitle Track Switching**: Instant native audio and DVB/Teletext/CEA subtitle track enumeration and hardware switching via `webapis.avplay`.
- **WASM Loopback Manifest Repair & QR Phone Remote**: WebAssembly loopback socket server for 32-bit HLS sequence repair, paired with LAN WebAssembly management socket powering the on-TV QR setup and Smart Remote.

### Changed

- **React 19 & Zustand 5 Foundation**: Upgraded core architecture with strict TypeScript, Vite 8 bundler, Biome formatting, and automated Vitest verification.
- **Low-Latency Live Buffer**: 1000ms live playback buffer tuned for IPTV Manager's Rust MPEG-TS proxy (`Port 8001`), paired with 5000ms VOD streaming buffers.
- **Dual Authentication Support**: Seamless support for standard Xtream Codes credentials and streamlined single-token IPTV Manager authentication (`x-zappa-token`).
- **Batch EPG Loading**: Single-request `/api/epg/batch` integration for instantaneous home grid guide population.
- **SD Aspect Ratio Detection**: Automatic 4:3 SD aspect-ratio detection (`NARROW_ASPECT = 1.6`) and scaling in `Player`.

### Fixed

- **Logo Eviction Regression**: Completely eliminated live channel logo drops caused by VOD catalog persistence by isolating VOD into its own database.
- **Direct Fullscreen Seek Jitter**: Eliminated unintended OSD banner raises and scrubber jumps during rapid directional seeking at bare picture.
- **Return Navigation Hierarchy**: Strictly aligned all modal and panel dismissals to the 4 Remote Key Laws and 5-layer screen stack.


