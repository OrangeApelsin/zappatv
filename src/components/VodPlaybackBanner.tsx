import { useLocale } from "../hooks/useLocale";
import type { AudioTrack, Fit, SubtitleTrack } from "../services/player";
import type { PlaybackTarget } from "../types";
import { trackLabel, type VideoQualityTier } from "../services/playbackLabels";
import { formatAspectBadge } from "./PlaybackBanner";
import { Icon } from "./Icon";
import { Poster } from "./Poster";
import { QualityBadge } from "./QualityBadge";
import { ScrubberTimeline } from "./ScrubberTimeline";
import { Text } from "./Text";

export interface SeriesEpisodeInfo {
  seriesTitle?: string;
  seriesPoster?: string;
  seasonNum?: number;
  episodeNum?: number;
  episodeTitle?: string;
}

export interface VodPlaybackBannerProps {
  target: PlaybackTarget;
  elapsed?: number | null;
  duration?: number | null;
  paused?: boolean;
  osdActive?: boolean;
  activeRow?: "scrubber" | "transport" | "pills";
  rowIndex?: number;
  choiceLocked?: boolean;
  audioTracks?: readonly AudioTrack[];
  currentAudioTrack?: number;
  subtitleTracks?: readonly SubtitleTrack[];
  currentSubtitleTrack?: number;
  aspectId?: Fit;
  quality?: VideoQualityTier | null;
  episodeInfo?: SeriesEpisodeInfo;
  scrubPreview?: number | null;
  hasPrev?: boolean;
  hasNext?: boolean;
  onTogglePause?: () => void;
  onSeekBy?: (seconds: number) => void;
  onSeekTo?: (seconds: number) => void;
  onStepEpisode?: (delta: number) => void;
  onStop?: () => void;
  onSettings?: () => void;
  onSetAudioTrack?: (index: number) => void;
  onSetSubtitleTrack?: (index: number) => void;
  onStepChoice?: (index: 0 | 1, delta: -1 | 1) => void;
  onToggleChoiceLock?: (index: 0 | 1) => void;
  onCycleAspect?: () => void;
  onOpenEpisodes?: () => void;
  onSelectControl?: (row: "scrubber" | "transport" | "pills", index: number) => void;
}

export function VodPlaybackBanner({
  target,
  elapsed,
  duration,
  paused = false,
  osdActive = true,
  activeRow = "transport",
  rowIndex = 2, // default on play/pause
  choiceLocked = false,
  audioTracks = [],
  currentAudioTrack,
  subtitleTracks = [],
  currentSubtitleTrack,
  aspectId = "auto",
  quality,
  episodeInfo,
  scrubPreview,
  hasPrev = true,
  hasNext = true,
  onTogglePause,
  onSeekBy,
  onSeekTo,
  onStepEpisode,
  onStop,
  onSettings,
  onSetAudioTrack,
  onSetSubtitleTrack,
  onStepChoice,
  onToggleChoiceLock,
  onCycleAspect,
  onOpenEpisodes,
  onSelectControl,
}: VodPlaybackBannerProps) {
  const { t, direction } = useLocale();

  const isSeries = target.kind === "episode" || Boolean(episodeInfo?.seriesTitle);
  const displayTitle = isSeries
    ? episodeInfo?.seriesTitle || target.name
    : target.name || t("channel.unnamed");
  const posterSrc = isSeries ? episodeInfo?.seriesPoster || target.logo : target.logo;

  const episodeBadge = isSeries
    ? `S${String(episodeInfo?.seasonNum ?? 1).padStart(2, "0")}E${String(episodeInfo?.episodeNum ?? 1).padStart(2, "0")}${
        episodeInfo?.episodeTitle ? ` · ${episodeInfo.episodeTitle}` : ""
      }`
    : undefined;

  const activeAudio = audioTracks.find((track) => track.index === currentAudioTrack);
  const activeSubtitle =
    currentSubtitleTrack !== undefined && currentSubtitleTrack >= 0
      ? subtitleTracks.find((track) => track.index === currentSubtitleTrack)
      : undefined;

  const stepAudio = (delta: -1 | 1) => {
    if (onStepChoice) {
      onStepChoice(0, delta);
      return;
    }
    if (!audioTracks.length) return;
    const currentPos = Math.max(
      0,
      audioTracks.findIndex((track) => track.index === currentAudioTrack),
    );
    const nextTrack = audioTracks[(currentPos + delta + audioTracks.length) % audioTracks.length];
    if (nextTrack) onSetAudioTrack?.(nextTrack.index);
  };

  const stepSubtitle = (delta: -1 | 1) => {
    if (onStepChoice) {
      onStepChoice(1, delta);
      return;
    }
    const options = [-1, ...subtitleTracks.map((track) => track.index)];
    const currentPos = Math.max(0, options.indexOf(currentSubtitleTrack ?? -1));
    const nextSub = options[(currentPos + delta + options.length) % options.length] ?? -1;
    onSetSubtitleTrack?.(nextSub);
  };

  const pills = [
    {
      key: "audio",
      color: "red",
      isChoice: true as const,
      choiceIndex: 0 as const,
      prefix: `${t("osd.audio")}: `,
      value: trackLabel(activeAudio, t),
      onStep: stepAudio,
      onClick: () => onToggleChoiceLock?.(0),
    },
    {
      key: "subtitles",
      color: "none",
      isChoice: true as const,
      choiceIndex: 1 as const,
      prefix: `${t("osd.subtitles")}: `,
      value: activeSubtitle ? trackLabel(activeSubtitle, t) : t("common.none"),
      onStep: stepSubtitle,
      onClick: () => onToggleChoiceLock?.(1),
    },
    {
      key: "aspect",
      color: "yellow",
      isChoice: false as const,
      label: `${t("osd.aspect")}: ${formatAspectBadge(aspectId, t)}`,
      onClick: () => onCycleAspect?.(),
    },
    {
      key: "extra",
      color: "blue",
      isChoice: false as const,
      label: isSeries ? t("content.series") : t("guide.playFromStart"),
      onClick: () => {
        if (isSeries) onOpenEpisodes?.();
        else onSeekTo?.(0);
      },
    },
  ];

  const transportButtons = [
    {
      key: "prev",
      icon: "previous" as const,
      title:
        isSeries && (elapsed ?? 0) > 60
          ? t("osd.restart")
          : isSeries
            ? t("osd.previousEpisode")
            : t("osd.restart"),
      disabled: (elapsed ?? 0) > 60 ? false : isSeries ? !hasPrev : false,
      onClick: () => {
        if (isSeries && (elapsed ?? 0) > 60) onSeekTo?.(0);
        else if (isSeries) onStepEpisode?.(-1);
        else onSeekTo?.(0);
      },
    },
    {
      key: "rewind",
      icon: "rewind" as const,
      title: t("osd.rewind10"),
      disabled: false,
      onClick: () => onSeekBy?.(-10),
    },
    {
      key: "playPause",
      icon: (paused ? "play" : "pause") as "play" | "pause",
      title: paused ? t("common.play") : t("osd.pause"),
      primary: true,
      disabled: false,
      onClick: () => onTogglePause?.(),
    },
    {
      key: "forward",
      icon: "forward" as const,
      title: t("osd.forward10"),
      disabled: false,
      onClick: () => onSeekBy?.(10),
    },
    {
      key: "next",
      icon: "next" as const,
      title: t("osd.nextEpisode"),
      disabled: !hasNext,
      onClick: () => onStepEpisode?.(1),
    },
    {
      key: "stop",
      icon: "stop" as const,
      title: t("common.stop"),
      disabled: false,
      onClick: () => onStop?.(),
    },
    {
      key: "settings",
      icon: "settings" as const,
      title: t("common.settings"),
      disabled: false,
      onClick: () => onSettings?.(),
    },
  ];

  const activeTransportDescription =
    osdActive && activeRow === "transport" ? (transportButtons[rowIndex]?.title ?? "") : "";

  return (
    <div className="pb-stack vod-stack">
      {/* Top Media Info Header */}
      <div className="pb vod-header">
        <div className="vod-osd-poster">
          <Poster src={posterSrc || undefined} name={displayTitle} />
        </div>
        <div className="pb-id">
          <Text value={displayTitle} className="pb-title" />
          <div className="pb-meta">
            {episodeBadge && <span className="vod-episode-badge">{episodeBadge}</span>}
            <Text value={target.group} className="pb-group" />
            <QualityBadge quality={quality === undefined ? "HD" : quality} />
          </div>
        </div>
      </div>

      {/* Scrubbable Timeline Track */}
      <div className="vod-timeline-row">
        <ScrubberTimeline
          elapsed={elapsed}
          duration={duration}
          focused={osdActive && activeRow === "scrubber"}
          activeScrub={(osdActive && activeRow === "scrubber") || scrubPreview != null}
          previewSeconds={scrubPreview}
          onCommitSeek={(targetSec) => onSeekTo?.(targetSec)}
          onCancelSeek={() => {}}
        />
      </div>

      {/* Icon-Only Transport Buttons Row + Unified Description */}
      <div className="vod-transport-row" role="toolbar" aria-label={t("osd.transport")}>
        <div className="vod-transport-actions">
          {transportButtons.map((btn, idx) => (
            <button
              key={btn.key}
              type="button"
              tabIndex={-1}
              aria-label={btn.title}
              title={btn.title}
              className={`vod-btn ${btn.primary ? "vod-btn-primary" : ""} ${
                btn.key === "stop" ? "vod-btn-stop" : ""
              } ${
                osdActive && activeRow === "transport" && rowIndex === idx ? "focused" : ""
              }`}
              disabled={btn.disabled}
              onMouseDown={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.keyCode === 13 || e.key === " ") {
                  e.preventDefault();
                }
              }}
              onClick={() => {
                onSelectControl?.("transport", idx);
                btn.onClick();
              }}
            >
              <Icon name={btn.icon} />
            </button>
          ))}
        </div>
        <span className="vod-transport-description" aria-live="polite">
          {activeTransportDescription}
        </span>
      </div>

      {/* Color-Coded Controls Pills Row */}
      <div
        className="pb-controls vod-controls-row"
        role="toolbar"
        aria-label={t("osd.controls")}
      >
        {pills.map((pill, pillIndex) => {
          const isFocused = osdActive && activeRow === "pills" && rowIndex === pillIndex;
          const isLocked = pill.isChoice && isFocused && choiceLocked;
          return (
            <button
              key={pill.key}
              type="button"
              tabIndex={-1}
              data-choice-stepper={pill.isChoice ? "true" : undefined}
              className={`pb-pill ${pill.isChoice ? "pb-choice" : ""} ${
                isFocused ? "focused" : ""
              } ${isLocked ? "locked" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.keyCode === 13 || e.key === " ") {
                  e.preventDefault();
                }
              }}
              onClick={() => {
                onSelectControl?.("pills", pillIndex);
                pill.onClick();
              }}
            >
              {pill.color !== "none" && (
                <span className={`pb-pill-badge badge-${pill.color}`} aria-hidden="true" />
              )}
              {pill.isChoice ? (
                <>
                  <span className="pb-choice-prefix">{pill.prefix}</span>
                  <span
                    className="choice-stepper-arrow prev"
                    aria-hidden="true"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectControl?.("pills", pillIndex);
                      pill.onStep(-1);
                    }}
                  >
                    <Icon name={direction === "rtl" ? "chevronRight" : "chevronLeft"} />
                  </span>
                  <span className="choice-stepper-value">{pill.value}</span>
                  <span
                    className="choice-stepper-arrow next"
                    aria-hidden="true"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectControl?.("pills", pillIndex);
                      pill.onStep(1);
                    }}
                  >
                    <Icon name={direction === "rtl" ? "chevronLeft" : "chevronRight"} />
                  </span>
                </>
              ) : (
                <span>{pill.label}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
