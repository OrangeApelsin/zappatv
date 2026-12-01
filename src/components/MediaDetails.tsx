import { isResumableProgress, usePersonal } from "../stores/personal";
import { memo, type ReactNode } from "react";
import { useLocale } from "../hooks/useLocale";
import {
  formatXtreamRating,
  type XtreamEpisode,
  type XtreamMovieDetail,
  type XtreamSeriesDetail,
} from "../services/xtream";
import type { LibraryLoadState } from "../stores/library";
import { Icon } from "./Icon";
import { Poster } from "./Poster";
import { BrowseStatus } from "./BrowseStatus";
import { clock } from "./PlaybackBanner";

export type FiniteSelection =
  | { kind: "movie"; item: XtreamMovieDetail; itemKeys: string[]; restart?: boolean }
  | { kind: "episode"; item: XtreamEpisode; restart?: boolean };

export function MediaHero({
  detail,
  compact = false,
  actions,
}: {
  detail: XtreamMovieDetail | XtreamSeriesDetail;
  compact?: boolean;
  actions?: ReactNode;
}) {
  const { t } = useLocale();
  const isWatched = usePersonal((s) => s.watched.includes(detail.key));
  const duration = "durationSeconds" in detail ? detail.durationSeconds : undefined;
  const rating = formatXtreamRating(detail.rating);
  const videoCodec = "videoCodec" in detail ? detail.videoCodec : undefined;
  const videoResolution = "videoResolution" in detail ? detail.videoResolution : undefined;
  const audioCodec = "audioCodec" in detail ? detail.audioCodec : undefined;
  const bitrate = "bitrate" in detail ? detail.bitrate : undefined;
  const specs = [
    videoResolution,
    videoCodec,
    audioCodec,
    bitrate ? `${Math.round(bitrate / 1000)} Mbps` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className={`media-hero ${compact ? "compact" : ""}`}>
        {!compact && detail.backdrop && (
          <div
            className="media-backdrop"
            style={{ backgroundImage: `url("${detail.backdrop}")` }}
            aria-hidden="true"
          />
        )}
        <div className="media-poster">
          {detail.logo ? (
            <Poster src={detail.logo} name={detail.name} />
          ) : (
            <Icon name={"seriesId" in detail ? "series" : "movie"} />
          )}
        </div>
        <div className="media-hero-copy">
          <h2 className="media-title">{detail.name}</h2>
          <div className="media-badges">
            {detail.year && <span className="media-badge">{detail.year}</span>}
            {duration !== undefined && <span className="media-badge">{clock(duration)}</span>}
            {detail.age && <span className="media-badge">{detail.age}</span>}
            {rating && (
              <span className="media-badge rating">
                <Icon name="star" />
                <span>{rating}</span>
              </span>
            )}
            {videoResolution && <span className="media-badge">{videoResolution}</span>}
            {detail.tmdbId && <span className="media-badge">TMDB {detail.tmdbId}</span>}
            {isWatched && <span className="media-badge watched">✓ {t("library.watched")}</span>}
          </div>
          {actions}
          {compact && (
            <>
              {detail.plot && <p className="media-plot">{detail.plot}</p>}
              {detail.cast && <p className="media-cast">{detail.cast}</p>}
            </>
          )}
          {!compact && detail.plot && (
            <div className="media-meta-row media-meta-overview">
              <span className="media-meta-label">{t("library.overview")}</span>
              <p className="media-plot">{detail.plot}</p>
            </div>
          )}
        </div>
      </div>
      {!compact &&
        (detail.cast ||
          detail.director ||
          detail.genre ||
          detail.releaseDate ||
          detail.country ||
          specs) && (
          <div className="media-meta-sections">
            {detail.cast && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.cast")}</span>
                <span className="media-meta-value">{detail.cast}</span>
              </div>
            )}
            {detail.director && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.director")}</span>
                <span className="media-meta-value">{detail.director}</span>
              </div>
            )}
            {detail.genre && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.genre")}</span>
                <span className="media-meta-value">{detail.genre}</span>
              </div>
            )}
            {detail.releaseDate && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.releaseDate")}</span>
                <span className="media-meta-value">{detail.releaseDate}</span>
              </div>
            )}
            {detail.country && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.country")}</span>
                <span className="media-meta-value">{detail.country}</span>
              </div>
            )}
            {specs && (
              <div className="media-meta-row">
                <span className="media-meta-label">{t("library.mediaSpecs")}</span>
                <span className="media-meta-value">{specs}</span>
              </div>
            )}
          </div>
        )}
    </>
  );
}

export function MediaBreadcrumb({ items }: { items: readonly string[] }) {
  const shown = items.slice(0, -1).slice(-2);
  return (
    <div className="media-breadcrumb" aria-hidden="true">
      {shown.map((item, index) => (
        <span
          key={item}
          className={`media-breadcrumb-part ${index === shown.length - 1 ? "current" : ""}`}
        >
          {index > 0 && <span className="media-breadcrumb-separator">›</span>}
          <span>{item}</span>
        </span>
      ))}
    </div>
  );
}

export const MediaDetails = memo(function MediaDetails({
  state,
  title,
  trail,
  detail,
  itemKeys,
  resumeAt,
  focused,
  backFocused,
  retryFocused = false,
  onBack,
  onPlay,
  onRetry,
  extraActions,
  iconActions = false,
  actionCaption,
}: {
  state: LibraryLoadState;
  title: string;
  trail: readonly string[];
  detail?: XtreamMovieDetail;
  itemKeys: string[];
  resumeAt?: number;
  focused: boolean;
  backFocused: boolean;
  retryFocused?: boolean;
  onBack: () => void;
  onPlay: (selection: FiniteSelection) => void;
  onRetry: () => void;
  extraActions?: ReactNode;
  iconActions?: boolean;
  actionCaption?: string;
}) {
  const { t } = useLocale();
  const storedEntry = usePersonal((s) =>
    s.progress.find((entry) => entry.itemKey === detail?.key),
  );
  const isWatched = usePersonal((s) => (detail ? s.watched.includes(detail.key) : false));
  const storedResume =
    !isWatched && isResumableProgress(storedEntry) ? storedEntry?.seconds : undefined;
  const currentResume = storedResume ?? resumeAt;
  const playAction = detail ? (
    currentResume ? (
      <>
        <button
          type="button"
          className={`btn tonal ${iconActions ? "media-icon-btn" : ""} media-play-action media-resume-action ${focused && !backFocused && !retryFocused ? "selected" : ""}`}
          aria-label={`${t("library.resume")} ${clock(currentResume)}`}
          onClick={() => onPlay({ kind: "movie", item: detail, itemKeys })}
        >
          <Icon name="play" />
          {!iconActions && <span>{`${t("library.resume")} ${clock(currentResume)}`}</span>}
        </button>
        <button
          type="button"
          className={`btn tonal ${iconActions ? "media-icon-btn" : ""} media-play-action media-restart-action`}
          aria-label={t("library.playFromBeginning")}
          onClick={() => onPlay({ kind: "movie", item: detail, itemKeys, restart: true })}
        >
          <Icon name={iconActions ? "restart" : "refresh"} />
          {!iconActions && <span>{t("library.playFromBeginning")}</span>}
        </button>
      </>
    ) : (
      <button
        type="button"
        className={`btn tonal ${iconActions ? "media-icon-btn" : ""} media-play-action ${focused && !backFocused && !retryFocused ? "selected" : ""}`}
        aria-label={t("common.play")}
        onClick={() => onPlay({ kind: "movie", item: detail, itemKeys })}
      >
        <Icon name="play" />
        {!iconActions && <span>{t("common.play")}</span>}
      </button>
    )
  ) : null;
  const actionRow = (
    <div className={iconActions ? "media-icon-actions-wrap" : ""}>
      <div className={iconActions ? "media-icon-actions" : "media-side-actions"}>
        {playAction}
        {extraActions}
      </div>
      {iconActions && actionCaption && (
        <span className="media-action-caption" aria-live="polite">
          {actionCaption}
        </span>
      )}
    </div>
  );
  return (
    <div className={`list pane media-details ${focused ? "focused" : ""}`}>
      <div className="pane-head media-appbar">
        <button
          type="button"
          className={`media-back ${backFocused ? "selected" : ""}`}
          aria-label={t("common.back")}
          onClick={onBack}
        >
          <Icon name="back" />
        </button>
        <p className="panel-title">{detail?.name || title}</p>
      </div>
      <MediaBreadcrumb items={trail} />
      {state === "loading" && (
        <div className="media-state" role="status">
          <span className="spinner" />
          <span>{t("library.loading")}</span>
        </div>
      )}
      {state === "failed" && (
        <BrowseStatus
          state="failed"
          stale={!!detail}
          focused={retryFocused}
          onRetry={onRetry}
        />
      )}
      {detail && (state === "loaded" || state === "failed" || state === "loading") && (
        <div className="media-detail-body">
          <MediaHero
            detail={detail}
            actions={extraActions || iconActions ? actionRow : undefined}
          />
          {!extraActions && !iconActions && playAction}
        </div>
      )}
      {!detail && extraActions && actionRow}
    </div>
  );
});
