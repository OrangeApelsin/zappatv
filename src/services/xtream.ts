import type { Channel } from "../types";
import { UNCATEGORISED } from "./m3u";
import type { XtreamOutput, XtreamSource } from "./playlistUrl";
import { categoryRequest } from "./categoryRequests";
import { readCategories } from "../workers/vodWorker";

export type XtreamContentKind = "live" | "movie" | "series";

export interface XtreamAccount {
  status: string;
  expiresAt?: number;
  isTrial: boolean;
  activeConnections?: number;
  createdAt?: number;
  maxConnections?: number;
}

export interface XtreamSession {
  server: string;
  username: string;
  password: string;
  output: XtreamOutput;
  streamOrigin: string;
  account: XtreamAccount;
  token?: string;
}

export interface XtreamCategory {
  key: string;
  id: string;
  kind: XtreamContentKind;
  name: string;
  count?: number;
}

export interface XtreamMovie {
  key: string;
  streamId: string;
  categoryKey: string;
  name: string;
  logo: string;
  extension: string;
  year: string;
  rating: string;
}

export interface XtreamSeries {
  key: string;
  seriesId: string;
  categoryKey: string;
  name: string;
  logo: string;
  year: string;
  rating: string;
}

export interface XtreamEpisode {
  key: string;
  episodeId: string;
  seriesKey: string;
  season: number;
  number: number;
  name: string;
  extension: string;
  logo?: string;
  durationSeconds?: number;
  plot?: string;
  rating?: string;
  releaseDate?: string;
  videoResolution?: string;
  videoCodec?: string;
  audioCodec?: string;
}

export interface XtreamMovieDetail extends XtreamMovie {
  plot: string;
  cast: string;
  director: string;
  genre: string;
  releaseDate: string;
  durationSeconds?: number;
  country?: string;
  age?: string;
  backdrop?: string;
  tmdbId?: string;
  youtubeTrailer?: string;
  videoCodec?: string;
  videoResolution?: string;
  audioCodec?: string;
  bitrate?: number;
  added?: number;
}

export interface XtreamSeriesDetail extends XtreamSeries {
  plot: string;
  cast: string;
  director: string;
  genre: string;
  releaseDate: string;
  episodes: XtreamEpisode[];
  country?: string;
  age?: string;
  backdrop?: string;
  tmdbId?: string;
  youtubeTrailer?: string;
  episodeRunTime?: string;
}

export interface XtreamProgramme {
  id: string;
  title: string;
  description: string;
  start: string;
  end: string;
  startTimestamp?: number;
  stopTimestamp?: number;
  archived: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const number = (value: unknown): number | undefined => {
  if (value === "" || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const integer = (value: unknown): number | undefined => {
  const parsed = number(value);
  return parsed === undefined ? undefined : Math.floor(parsed);
};

export const formatXtreamRating = (value: unknown): string => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed.toFixed(1) : "";
};

const browserUsesHttps = () =>
  typeof window !== "undefined" && window.location.protocol === "https:";

const applyBrowserTransport = (url: URL): URL => {
  if (browserUsesHttps() && url.protocol === "http:") url.protocol = "https:";
  return url;
};

const httpUrl = (value: string, base?: string): URL | null => {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return applyBrowserTransport(url);
  } catch {
    return null;
  }
};

const address = (value: unknown, base: string): string => {
  const url = httpUrl(text(value), base);
  return url?.toString() ?? "";
};

export const endpoint = (
  server: string,
  username: string,
  password: string,
  action?: string,
  parameters: Record<string, string> = {},
): string => {
  const url = httpUrl(server);
  if (!url) throw new Error("invalid Xtream server origin");
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/player_api.php`;
  url.search = "";
  url.hash = "";
  url.searchParams.set("username", username);
  url.searchParams.set("password", password);
  if (action) url.searchParams.set("action", action);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
  return url.toString();
};

const json = async (url: string, signal?: AbortSignal, token?: string): Promise<unknown> => {
  const response = await fetch(url, {
    cache: "no-cache",
    signal,
    ...(token ? { headers: { "x-zappa-token": token } } : {}),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new Error("Xtream returned malformed JSON");
  }
};

const api = (
  session: XtreamSession,
  action: string,
  parameters: Record<string, string> = {},
  signal?: AbortSignal,
) =>
  json(
    endpoint(session.server, session.username, session.password, action, parameters),
    signal,
    session.token,
  );

const configuredOrigin = (server: string): URL => {
  const url = httpUrl(server);
  if (!url) throw new Error("invalid Xtream server origin");
  return url;
};

const validPort = (value: unknown): string => {
  const port = text(value);
  if (!/^\d+$/.test(port)) return "";
  const parsed = Number(port);
  return parsed >= 1 && parsed <= 65535 ? String(parsed) : "";
};

const providerOrigin = (server: string, value: unknown): string => {
  const configured = configuredOrigin(server);
  if (value !== undefined && value !== null && !isRecord(value)) {
    throw new Error("Xtream authentication returned an invalid response");
  }
  const info = isRecord(value) ? value : {};
  const suppliedHost = text(info.url).trim();
  let supplied: URL | null = null;
  if (suppliedHost) {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(suppliedHost);
    supplied = httpUrl(hasScheme ? suppliedHost : `${configured.protocol}//${suppliedHost}`);
    if (!supplied) throw new Error("invalid Xtream stream origin");
  }

  const protocolField = text(info.server_protocol).replace(/:$/, "").toLowerCase();
  const providerProtocol =
    protocolField === "http" || protocolField === "https"
      ? `${protocolField}:`
      : (supplied?.protocol ?? configured.protocol);
  const protocol =
    browserUsesHttps() && providerProtocol === "http:" ? "https:" : providerProtocol;
  const hostname = supplied?.hostname || configured.hostname;
  const providerPort = validPort(protocol === "https:" ? info.https_port : info.port);
  const port = providerPort || supplied?.port || configured.port;
  const origin = new URL(`${protocol}//${hostname}`);
  if (port) origin.port = port;
  return origin.origin;
};

const optionalAccountNumber = (
  target: XtreamAccount,
  key: keyof XtreamAccount,
  value: unknown,
) => {
  const parsed = integer(value);
  if (parsed !== undefined) Object.assign(target, { [key]: parsed });
};

export async function authenticateXtream(
  source: XtreamSource,
  signal?: AbortSignal,
): Promise<XtreamSession> {
  const token =
    source.token?.trim() ||
    (!source.password && source.username.trim() ? source.username.trim() : undefined);
  const username = token ?? source.username;
  const password = token ?? source.password;
  const payload = await json(endpoint(source.server, username, password), signal, token);
  if (!isRecord(payload) || !isRecord(payload.user_info)) {
    throw new Error("Xtream authentication returned an invalid response");
  }
  const user = payload.user_info;
  if (Number(user.auth) !== 1) throw new Error("Xtream login was rejected");
  const status = text(user.status);
  const expiresAt = integer(user.exp_date);

  const account: XtreamAccount = {
    status,
    ...(expiresAt ? { expiresAt } : {}),
    isTrial: Number(user.is_trial) === 1,
  };
  optionalAccountNumber(account, "activeConnections", user.active_cons);
  optionalAccountNumber(account, "createdAt", user.created_at);
  optionalAccountNumber(account, "maxConnections", user.max_connections);

  return {
    server: applyBrowserTransport(configuredOrigin(source.server))
      .toString()
      .replace(/\/$/, ""),
    username,
    password,
    output: source.output,
    streamOrigin: providerOrigin(source.server, payload.server_info),
    account,
    ...(token ? { token } : {}),
  };
}

const categories = (value: unknown, kind: XtreamContentKind): XtreamCategory[] => {
  const result: XtreamCategory[] = [];
  const seen = new Set<string>();
  for (const category of records(value)) {
    const id = text(category.category_id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({
      key: `${kind}:${id}`,
      id,
      kind,
      name: text(category.category_name) || UNCATEGORISED,
      ...(integer(category.count) !== undefined ? { count: integer(category.count) } : {}),
    });
  }
  return result;
};

export async function loadXtreamCategories(
  session: XtreamSession,
  signal?: AbortSignal,
  scope?: string,
  force = false,
): Promise<XtreamCategory[]> {
  if (scope) {
    const lists = await Promise.all(
      (["live", "movie", "series"] as const).map((kind) =>
        loadXtreamContentCategories(session, kind, scope, signal, force),
      ),
    );
    return ([] as XtreamCategory[]).concat(...lists);
  }
  const [live, movies, series] = await Promise.all([
    api(session, "get_live_categories", {}, signal),
    api(session, "get_vod_categories", {}, signal),
    api(session, "get_series_categories", {}, signal),
  ]);
  return [
    ...categories(live, "live"),
    ...categories(movies, "movie"),
    ...categories(series, "series"),
  ];
}

export function loadXtreamContentCategories(
  session: XtreamSession,
  kind: XtreamContentKind,
  scope: string,
  signal?: AbortSignal,
  force = false,
): Promise<XtreamCategory[]> {
  return categoryRequest(
    `${scope}:${kind}`,
    async (owned) => {
      const action =
        kind === "live"
          ? "get_live_categories"
          : kind === "movie"
            ? "get_vod_categories"
            : "get_series_categories";
      const raw = await api(session, action, {}, owned);
      readCategories(JSON.stringify(raw));
      return categories(raw, kind);
    },
    signal,
    force,
  );
}

export const itemKey = (playlistId: string, kind: XtreamContentKind | "episode", id: string) =>
  `xtream:${playlistId}:${kind}:${id}`;

const pathUrl = (
  session: XtreamSession,
  kind: "live" | "movie" | "series",
  id: string,
  extension: string,
): string =>
  `${session.streamOrigin}/${kind}/${encodeURIComponent(session.username)}/${encodeURIComponent(session.password)}/${encodeURIComponent(id)}.${encodeURIComponent(extension)}`;

export const buildXtreamLiveUrl = (session: XtreamSession, streamId: string): string =>
  pathUrl(session, "live", streamId, session.output);

export const buildXtreamMovieUrl = (
  session: XtreamSession,
  streamId: string,
  extension: string,
): string => pathUrl(session, "movie", streamId, extension);

export const buildXtreamEpisodeUrl = (
  session: XtreamSession,
  episodeId: string,
  extension: string,
): string => pathUrl(session, "series", episodeId, extension);

export const buildXtreamCatchupUrl = (
  session: XtreamSession,
  streamId: string,
  durationMinutes: number,
  start: string,
): string => {
  const providerStart = start
    .slice(0, 16)
    .replace(" ", ":")
    .replace(/:/g, (match, offset) => (offset > 10 ? "-" : match));
  return `${session.streamOrigin}/timeshift/${encodeURIComponent(session.username)}/${encodeURIComponent(session.password)}/${encodeURIComponent(String(Math.floor(durationMinutes)))}/${encodeURIComponent(providerStart).replace(/%3A/gi, ":")}/${encodeURIComponent(streamId)}.ts`;
};

export async function loadXtreamLive(
  session: XtreamSession,
  playlistId: string,
  signal?: AbortSignal,
): Promise<Channel[]> {
  const payload = await api(session, "get_live_streams", {}, signal);
  const result: Channel[] = [];
  const seen = new Set<string>();
  for (const stream of records(payload)) {
    const streamId = text(stream.stream_id);
    if (!streamId || seen.has(streamId)) continue;
    seen.add(streamId);
    const categoryKey = `live:${text(stream.category_id)}`;
    const directSource = address(stream.direct_source, session.streamOrigin);
    result.push({
      id: itemKey(playlistId, "live", streamId),
      name: text(stream.name),
      logo: address(stream.stream_icon, session.streamOrigin),
      group: categoryKey,
      url: directSource || buildXtreamLiveUrl(session, streamId),
      quality: "",
      number: integer(stream.num) || result.length + 1,
      xtream: {
        playlistId,
        streamId,
        categoryKey,
        archiveDays: integer(stream.tv_archive_duration) ?? 0,
        directSource,
      },
    });
  }
  return result;
}

export async function loadXtreamMovies(
  session: XtreamSession,
  playlistId: string,
  categoryId: string,
  signal?: AbortSignal,
): Promise<XtreamMovie[]> {
  const payload = await api(
    session,
    "get_vod_streams",
    categoryId ? { category_id: categoryId } : {},
    signal,
  );
  const result: XtreamMovie[] = [];
  const seen = new Set<string>();
  for (const movie of records(payload)) {
    const streamId = text(movie.stream_id);
    if (!streamId || seen.has(streamId)) continue;
    seen.add(streamId);
    const itemCategory = text(movie.category_id) || categoryId;
    result.push({
      key: itemKey(playlistId, "movie", streamId),
      streamId,
      categoryKey: `movie:${itemCategory}`,
      name: text(movie.name),
      logo: address(movie.stream_icon, session.streamOrigin),
      extension: text(movie.container_extension),
      year: text(movie.year),
      rating: formatXtreamRating(movie.rating),
    });
  }
  return result;
}

export async function loadXtreamSeries(
  session: XtreamSession,
  playlistId: string,
  categoryId: string,
  signal?: AbortSignal,
): Promise<XtreamSeries[]> {
  const payload = await api(
    session,
    "get_series",
    categoryId ? { category_id: categoryId } : {},
    signal,
  );
  const result: XtreamSeries[] = [];
  const seen = new Set<string>();
  for (const series of records(payload)) {
    const seriesId = text(series.series_id);
    if (!seriesId || seen.has(seriesId)) continue;
    seen.add(seriesId);
    const itemCategory = text(series.category_id) || categoryId;
    const releaseDate = text(series.releaseDate) || text(series.release_date);
    result.push({
      key: itemKey(playlistId, "series", seriesId),
      seriesId,
      categoryKey: `series:${itemCategory}`,
      name: text(series.name),
      logo: address(series.cover, session.streamOrigin),
      year: text(series.year) || releaseDate.slice(0, 4),
      rating: formatXtreamRating(series.rating),
    });
  }
  return result;
}

const detailRecord = (payload: unknown, field: string): Record<string, unknown> => {
  if (!isRecord(payload)) throw new Error("Xtream detail returned an invalid response");
  const value = payload[field];
  return isRecord(value) ? value : {};
};

const durationSeconds = (value: Record<string, unknown>): number | undefined => {
  const seconds = integer(value.duration_secs);
  if (seconds !== undefined && seconds > 0) return seconds;
  const minutes = integer(value.runtime_minutes) ?? integer(value.runtime);
  if (minutes !== undefined && minutes > 0) return minutes * 60;
  const parts = text(value.duration).split(":").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return seconds;
  }
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
};

const nameList = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  const names: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const trimmed = entry.trim();
      if (trimmed) names.push(trimmed);
    } else if (isRecord(entry)) {
      const trimmed = text(entry.name).trim();
      if (trimmed) names.push(trimmed);
    }
  }
  return names.join(", ");
};

const crewDirectors = (value: unknown): string => {
  if (!Array.isArray(value)) return "";
  const names: string[] = [];
  for (const entry of value) {
    if (
      isRecord(entry) &&
      text(entry.job).trim().toLowerCase() === "director" &&
      text(entry.name).trim()
    ) {
      const name = text(entry.name).trim();
      if (!names.includes(name)) names.push(name);
    }
  }
  return names.join(", ");
};

const firstAddress = (value: unknown, base: string): string => {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const resolved = address(entry, base);
      if (resolved) return resolved;
    }
    return "";
  }
  return address(value, base);
};

const resolutionText = (video: Record<string, unknown>): string => {
  const width = integer(video.width);
  const height = integer(video.height);
  if (width && height) return `${width}×${height}`;
  return "";
};

export async function loadXtreamMovieDetail(
  session: XtreamSession,
  playlistId: string,
  streamId: string,
  signal?: AbortSignal,
): Promise<XtreamMovieDetail> {
  const payload = await api(session, "get_vod_info", { vod_id: streamId }, signal);
  const root = isRecord(payload) ? payload : {};
  const info = detailRecord(payload, "info");
  const movie = detailRecord(payload, "movie_data");
  const duration = durationSeconds(info) ?? durationSeconds(movie) ?? durationSeconds(root);
  const releaseDate =
    text(info.releasedate) ||
    text(info.releaseDate) ||
    text(info.release_date) ||
    text(movie.releasedate) ||
    text(movie.release_date) ||
    text(root.releasedate) ||
    text(root.release_date);
  const backdrop = firstAddress(
    info.backdrop_path ?? info.backdrop ?? info.cover_big ?? movie.backdrop_path ?? root.backdrop_path,
    session.streamOrigin,
  );
  const country = text(info.country) || text(movie.country) || text(root.country);
  const age =
    text(info.age) ||
    text(info.mpaa_rating) ||
    text(info.mpaa) ||
    text(movie.age) ||
    text(movie.mpaa_rating) ||
    text(root.age) ||
    text(root.mpaa_rating);
  const tmdbId =
    text(info.tmdb_id) || text(info.tmdb) || text(movie.tmdb_id) || text(root.tmdb_id);
  const youtubeTrailer =
    text(info.youtube_trailer) ||
    text(info.trailer) ||
    text(movie.youtube_trailer) ||
    text(root.youtube_trailer);
  const video = isRecord(info.video) ? info.video : isRecord(movie.video) ? movie.video : {};
  const audio = isRecord(info.audio) ? info.audio : isRecord(movie.audio) ? movie.audio : {};
  const videoCodec = text(video.codec_name).toUpperCase();
  const videoResolution = resolutionText(video);
  const audioCodecName = text(audio.codec_name).toUpperCase();
  const audioChannels = integer(audio.channels);
  const audioCodec = audioCodecName
    ? audioChannels
      ? `${audioCodecName} ${audioChannels}ch`
      : audioCodecName
    : "";
  const bitrate = integer(info.bitrate) ?? integer(movie.bitrate);
  const added = integer(movie.added) ?? integer(info.added);
  return {
    key: itemKey(playlistId, "movie", streamId),
    streamId,
    categoryKey: `movie:${text(movie.category_id)}`,
    name: text(info.name) || text(movie.name) || text(root.name),
    logo: address(
      info.movie_image || info.cover_big || movie.stream_icon || root.movie_image || root.cover,
      session.streamOrigin,
    ),
    extension: text(movie.container_extension) || text(root.container_extension),
    year: text(movie.year) || text(info.year) || text(root.year) || releaseDate.slice(0, 4),
    rating: formatXtreamRating(info.rating) || text(movie.rating) || formatXtreamRating(root.rating),
    plot:
      text(info.plot) ||
      text(info.description) ||
      text(info.overview) ||
      text(movie.plot) ||
      text(movie.description) ||
      text(movie.overview) ||
      text(root.plot) ||
      text(root.overview),
    cast:
      nameList(info.cast) ||
      nameList(info.actors) ||
      nameList(info.stars) ||
      nameList(movie.cast) ||
      nameList(movie.actors) ||
      nameList(root.cast) ||
      nameList(root.actors),
    director:
      nameList(info.director) ||
      crewDirectors(info.crew) ||
      nameList(movie.director) ||
      crewDirectors(movie.crew) ||
      nameList(root.director) ||
      crewDirectors(root.crew),
    genre:
      nameList(info.genre) ||
      nameList(info.genres) ||
      nameList(movie.genre) ||
      nameList(movie.genres) ||
      text(movie.category_name) ||
      nameList(root.genre) ||
      nameList(root.genres),
    releaseDate,
    ...(duration !== undefined ? { durationSeconds: duration } : {}),
    ...(country ? { country } : {}),
    ...(age ? { age } : {}),
    ...(backdrop ? { backdrop } : {}),
    ...(tmdbId ? { tmdbId } : {}),
    ...(youtubeTrailer ? { youtubeTrailer } : {}),
    ...(videoCodec ? { videoCodec } : {}),
    ...(videoResolution ? { videoResolution } : {}),
    ...(audioCodec ? { audioCodec } : {}),
    ...(bitrate !== undefined && bitrate > 0 ? { bitrate } : {}),
    ...(added !== undefined ? { added } : {}),
  };
}

export async function loadXtreamSeriesDetail(
  session: XtreamSession,
  playlistId: string,
  seriesId: string,
  signal?: AbortSignal,
): Promise<XtreamSeriesDetail> {
  const payload = await api(session, "get_series_info", { series_id: seriesId }, signal);
  if (!isRecord(payload)) throw new Error("Xtream detail returned an invalid response");
  const info = isRecord(payload.info) ? payload.info : {};
  const seriesKey = itemKey(playlistId, "series", seriesId);
  const episodes: XtreamEpisode[] = [];
  const seen = new Set<string>();
  if (isRecord(payload.episodes)) {
    const seasons = Object.keys(payload.episodes)
      .map(Number)
      .filter((season) => Number.isInteger(season) && season >= 0)
      .sort((left, right) => left - right);
    for (const season of seasons) {
      for (const episode of records(payload.episodes[String(season)])) {
        const episodeId = text(episode.id);
        if (!episodeId || seen.has(episodeId)) continue;
        seen.add(episodeId);
        const episodeInfo = isRecord(episode.info) ? episode.info : {};
        const duration = durationSeconds(episodeInfo) ?? durationSeconds(episode);
        const epThumb =
          text(episodeInfo.movie_image) ||
          text(episodeInfo.cover_big) ||
          text(episodeInfo.still_path) ||
          text(episode.movie_image) ||
          text(episode.cover) ||
          text(episode.stream_icon);
        const plot =
          text(episodeInfo.plot) ||
          text(episodeInfo.overview) ||
          text(episodeInfo.description) ||
          text(episode.plot) ||
          text(episode.overview) ||
          text(episode.description);
        const rating = formatXtreamRating(
          episodeInfo.rating ?? episode.rating ?? episodeInfo.rating_5based,
        );
        const releaseDate =
          text(episodeInfo.releasedate) ||
          text(episodeInfo.release_date) ||
          text(episodeInfo.air_date) ||
          text(episode.releasedate) ||
          text(episode.release_date) ||
          text(episode.air_date);
        const video = isRecord(episodeInfo.video)
          ? episodeInfo.video
          : isRecord(episode.video)
            ? episode.video
            : {};
        const audio = isRecord(episodeInfo.audio)
          ? episodeInfo.audio
          : isRecord(episode.audio)
            ? episode.audio
            : {};
        const videoCodec = text(video.codec_name).toUpperCase();
        const videoResolution =
          resolutionText(video) ||
          text(episodeInfo.resolution) ||
          text(episode.resolution);
        const audioCodecName = text(audio.codec_name).toUpperCase();
        const audioChannels = integer(audio.channels);
        const audioCodec = audioCodecName
          ? audioChannels
            ? `${audioCodecName} ${audioChannels}ch`
            : audioCodecName
          : "";
        episodes.push({
          key: itemKey(playlistId, "episode", episodeId),
          episodeId,
          seriesKey,
          season,
          number: integer(episode.episode_num) ?? 0,
          name: text(episode.title),
          extension: text(episode.container_extension),
          ...(epThumb ? { logo: address(epThumb, session.streamOrigin) } : {}),
          ...(duration !== undefined ? { durationSeconds: duration } : {}),
          ...(plot ? { plot } : {}),
          ...(rating ? { rating } : {}),
          ...(releaseDate ? { releaseDate } : {}),
          ...(videoResolution ? { videoResolution } : {}),
          ...(videoCodec ? { videoCodec } : {}),
          ...(audioCodec ? { audioCodec } : {}),
        });
      }
    }
  }
  const releaseDate =
    text(info.releaseDate) || text(info.release_date) || text(info.releasedate);
  const backdrop = firstAddress(
    info.backdrop_path ?? info.backdrop,
    session.streamOrigin,
  );
  const country = text(info.country);
  const age = text(info.age) || text(info.mpaa_rating) || text(info.mpaa);
  const tmdbId = text(info.tmdb_id) || text(info.tmdb);
  const youtubeTrailer = text(info.youtube_trailer) || text(info.trailer);
  const episodeRunTime = text(info.episode_run_time);
  return {
    key: seriesKey,
    seriesId,
    categoryKey: `series:${text(info.category_id)}`,
    name: text(info.name),
    logo: address(info.cover, session.streamOrigin),
    year: text(info.year) || releaseDate.slice(0, 4),
    rating: formatXtreamRating(info.rating),
    plot: text(info.plot) || text(info.description) || text(info.overview),
    cast: text(info.cast) || text(info.actors),
    director: text(info.director),
    genre: text(info.genre),
    releaseDate,
    episodes,
    ...(country ? { country } : {}),
    ...(age ? { age } : {}),
    ...(backdrop ? { backdrop } : {}),
    ...(tmdbId ? { tmdbId } : {}),
    ...(youtubeTrailer ? { youtubeTrailer } : {}),
    ...(episodeRunTime ? { episodeRunTime } : {}),
  };
}

const decodeBase64 = (value: unknown): string => {
  const supplied = text(value);
  if (!supplied || supplied.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(supplied)) {
    return supplied;
  }
  try {
    const binary = atob(supplied);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return supplied;
  }
};

export async function loadXtreamGuide(
  session: XtreamSession,
  streamId: string,
  signal?: AbortSignal,
): Promise<XtreamProgramme[]> {
  const payload = await api(
    session,
    "get_short_epg",
    { stream_id: streamId, limit: "20" },
    signal,
  );
  if (!isRecord(payload)) throw new Error("Xtream guide returned an invalid response");
  const result: XtreamProgramme[] = [];
  const seen = new Set<string>();
  for (const programme of records(payload.epg_listings)) {
    const id = text(programme.id) || text(programme.epg_id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const startTimestamp = integer(programme.start_timestamp);
    const stopTimestamp = integer(programme.stop_timestamp);
    result.push({
      id,
      title: decodeBase64(programme.title),
      description: decodeBase64(programme.description),
      start: text(programme.start),
      end: text(programme.end),
      ...(startTimestamp !== undefined ? { startTimestamp } : {}),
      ...(stopTimestamp !== undefined ? { stopTimestamp } : {}),
      archived: Number(programme.has_archive) === 1,
    });
  }
  return result;
}
