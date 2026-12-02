import { useLocale } from "../hooks/useLocale";
import { programmeProgress } from "../services/epgBatch";
import type { AudioTrack, Fit, SubtitleTrack } from "../services/player";
import type { Channel, PlaybackTarget } from "../types";
import { trackLabel, type VideoQualityTier } from "../services/playbackLabels";
import { useSettings } from "../stores/settings";
import { Text } from "./Text";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { QualityBadge } from "./QualityBadge";

/**
 * Which channel this is, and underneath it, what the keys do.
 *
 * Two boxes stacked, not one. They are two different kinds of thing: the top one is about the
 * programme and changes with every channel, the bottom one is about the remote and hardly
 * changes at all. Drawn as a single card with a rule across it they read as one statement, and
 * the eye has to work out which half it is looking at.
 *
 * Samsung's media player guidance describes a banner carrying the title, the playing status and
 * the controls together, appearing on input and withdrawing when the viewer stops interacting.
 * This is that with two things taken out of it:
 *
 * The progress bar went because it was the least honest thing on the screen. It was drawn from a
 * live window measured off the stream, and half of these servers report a window they do not
 * have, so a channel that had just started announced "8 minutes behind" over a picture that was
 * live. It also cost two of the four directions and a second focus level.
 *
 * The playing status went to the middle of the picture, where the picture it describes is. See
 * PictureState: this reports on the channel, that reports on the picture, and between them
 * nothing is said twice.
 *
 * There are no buttons at all. There were two, then one, and the last of them was a Reload that
 * asked the viewer to notice a frozen picture and do something about it. The player notices that
 * on its own now and fetches the channel again, so the button had nothing left to do that was
 * worth a permanent place on the screen.
 */

const BANNER_LOGO = { width: 132, height: 68 };

export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = whole % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
};

export interface PlaybackBannerProgramme {
  current?: string;
  next?: string;
  startTimestamp?: number;
  stopTimestamp?: number;
  progress?: number;
}

export interface PlaybackBannerOsd {
  active?: boolean;
  cursor?: number;
  choiceLocked?: boolean;
  audioTracks?: readonly AudioTrack[];
  currentAudioTrack?: number;
  subtitleTracks?: readonly SubtitleTrack[];
  currentSubtitleTrack?: number;
  aspectId?: Fit;
  canRestart?: boolean;
  onSelectPill?: (index: number) => void;
  onActivatePill?: (index: number) => void;
  onStepChoice?: (index: 0 | 1, delta: -1 | 1) => void;
  onToggleChoiceLock?: (index: 0 | 1) => void;
}

type PlaybackBannerProps = {
  elapsed?: number | null;
  duration?: number | null;
  resolution?: VideoQualityTier | null;
  programme?: PlaybackBannerProgramme;
  osd?: PlaybackBannerOsd;
  showNumbers?: boolean;
} & ({ channel: Channel; target?: never } | { channel?: never; target: PlaybackTarget });

export const formatAspectBadge = (
  fit: Fit | undefined,
  t: ReturnType<typeof useLocale>["t"],
): string => {
  switch (fit) {
    case "original":
      return t("settings.original");
    case "auto":
      return `${t("osd.auto")} 4:3`;
    case "fill":
      return t("settings.fill");
    case "stretch":
      return t("settings.stretch");
    default:
      return t("settings.fit");
  }
};

export function PlaybackBanner({
  channel,
  target,
  elapsed,
  duration,
  resolution,
  programme,
  osd,
  showNumbers: explicitShowNumbers,
}: PlaybackBannerProps) {
  const { t, time, direction } = useLocale();
  const settingsShowNumbers = useSettings((s) => s.showNumbers);
  const showNumbers = explicitShowNumbers ?? settingsShowNumbers;
  const item = target ?? channel;
  const finite = target?.mode === "finite";
  const displayName = item.name || t("channel.unnamed");
  const programmeTimeRange =
    programme?.startTimestamp !== undefined && programme?.stopTimestamp !== undefined
      ? `${time(new Date(programme.startTimestamp * 1000))} – ${time(new Date(programme.stopTimestamp * 1000))}`
      : undefined;
  const liveProgress =
    programme?.progress !== undefined
      ? programme.progress
      : programme?.startTimestamp !== undefined && programme?.stopTimestamp !== undefined
        ? programmeProgress({
            startTimestamp: programme.startTimestamp,
            stopTimestamp: programme.stopTimestamp,
          })
        : undefined;

  const activeAudio = osd?.audioTracks?.find((track) => track.index === osd.currentAudioTrack);
  const activeSubtitle =
    osd?.currentSubtitleTrack !== undefined && osd.currentSubtitleTrack >= 0
      ? osd?.subtitleTracks?.find((track) => track.index === osd.currentSubtitleTrack)
      : undefined;
  const pills = osd
    ? [
        {
          key: "audio",
          color: "red",
          isChoice: true as const,
          choiceIndex: 0 as const,
          prefix: `${t("osd.audio")}: `,
          value: trackLabel(activeAudio, t),
        },
        {
          key: "subtitles",
          color: "none",
          isChoice: true as const,
          choiceIndex: 1 as const,
          prefix: `${t("osd.subtitles")}: `,
          value: activeSubtitle ? trackLabel(activeSubtitle, t) : t("common.none"),
        },
        {
          key: "aspect",
          color: "yellow",
          isChoice: false as const,
          label: `${t("osd.aspect")}: ${formatAspectBadge(osd.aspectId, t)}`,
        },
        ...(osd.canRestart
          ? [
              {
                key: "restart",
                color: "blue",
                isChoice: false as const,
                label: t("guide.playFromStart"),
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="pb-stack">
      <div className="pb">
        {/* The number first and largest, because it is the one piece of a channel's identity a
            viewer can type, and on a row with no artwork it is all there is. */}
        {showNumbers && channel && <span className="pb-number">{String(channel.number)}</span>}
        <Logo
          src={item.logo}
          alt={displayName}
          className="pb-logo"
          width={BANNER_LOGO.width}
          height={BANNER_LOGO.height}
          intrinsic
        />
        <div className="pb-id">
          <Text value={displayName} className="pb-title" />
          <span className="pb-meta">
            <QualityBadge quality={resolution ?? channel?.quality} />
            {channel?.xtream && channel.xtream.archiveDays > 0 && (
              <span className="pb-archive">{`A${Math.min(99, channel.xtream.archiveDays)}`}</span>
            )}
            {finite && elapsed !== null && elapsed !== undefined && duration ? (
              <Text
                value={t("banner.finiteTime", {
                  elapsed: clock(elapsed),
                  duration: clock(duration),
                })}
                className="pb-group"
              />
            ) : (
              <Text value={item.group} className="pb-group" />
            )}
            {programmeTimeRange && (
              <span className="pb-programme-time">{programmeTimeRange}</span>
            )}
          </span>
          {channel && (programme?.current || programme?.next) && (
            <span className="pb-programmes">
              {programme.current && (
                <Text
                  value={t("banner.now", { title: programme.current })}
                  className="pb-programme"
                />
              )}
              {liveProgress !== undefined && (
                <span className="pb-epg-bar">
                  <span
                    className="pb-epg-fill"
                    style={{ width: `${Math.round(liveProgress * 100)}%` }}
                  />
                </span>
              )}
              {programme.next && (
                <Text
                  value={t("banner.next", { title: programme.next })}
                  className="pb-programme"
                />
              )}
            </span>
          )}
        </div>
      </div>

      {pills.length > 0 && (
        <div className="pb-controls" role="toolbar" aria-label={t("osd.controls")}>
          {pills.map((pill, pillIndex) => {
            const isFocused = Boolean(osd?.active && osd.cursor === pillIndex);
            const isLocked = Boolean(pill.isChoice && isFocused && osd?.choiceLocked);
            return (
              <button
                key={pill.key}
                type="button"
                tabIndex={-1}
                data-choice-stepper={pill.isChoice ? "true" : undefined}
                className={`pb-pill ${pill.isChoice ? "pb-choice" : ""} ${
                  isFocused ? "focused" : ""
                } ${isLocked ? "locked" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") event.preventDefault();
                }}
                onClick={() => {
                  osd?.onSelectPill?.(pillIndex);
                  if (pill.isChoice) {
                    osd?.onToggleChoiceLock?.(pill.choiceIndex);
                  } else {
                    osd?.onActivatePill?.(pillIndex);
                  }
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
                        osd?.onSelectPill?.(pillIndex);
                        osd?.onStepChoice?.(pill.choiceIndex, -1);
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
                        osd?.onSelectPill?.(pillIndex);
                        osd?.onStepChoice?.(pill.choiceIndex, 1);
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
      )}
    </div>
  );
}
