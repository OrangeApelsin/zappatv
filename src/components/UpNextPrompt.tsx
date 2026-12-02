import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "../hooks/useLocale";
import { KEY, useRemote } from "../hooks/useRemote";
import { Icon } from "./Icon";

export interface UpNextPromptProps {
  title: string;
  season?: number;
  episode?: number;
  seriesTitle?: string;
  thumbnail?: string;
  seconds: number;
  onPlayNow: () => void;
  onCancel: () => void;
}

const RADIUS = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ~150.796447

export function UpNextPrompt({
  title,
  season,
  episode,
  thumbnail,
  seconds,
  onPlayNow,
  onCancel,
}: UpNextPromptProps) {
  const { t } = useLocale();
  const [animated, setAnimated] = useState(false);
  const playBtnRef = useRef<HTMLButtonElement>(null);

  const initialSecRef = useRef(seconds > 0 ? seconds : 10);

  // Initialize ring animation on next animation frame
  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      setAnimated(true);
    });
    return () => cancelAnimationFrame(handle);
  }, []);

  // Auto-focus the standalone thumbnail button when prompt appears
  useEffect(() => {
    playBtnRef.current?.focus();
  }, []);

  const handleRemote = useCallback(
    (code: number, event: KeyboardEvent) => {
      if (code === KEY.ENTER) {
        event.preventDefault();
        event.stopPropagation();
        onPlayNow();
        return;
      }
      if (code === KEY.BACK || code === KEY.ESC) {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
    },
    [onCancel, onPlayNow],
  );

  useRemote(handleRemote);

  const total = initialSecRef.current > 0 ? initialSecRef.current : 10;
  const elapsed = Math.max(0, total - seconds);
  const elapsedRatio = Math.min(1, elapsed / total);
  const offset = CIRCUMFERENCE * elapsedRatio;

  const hasEpMeta = season !== undefined && episode !== undefined;

  return (
    <div
      id="upNextCard"
      className="up-next-card up-next-prompt"
      data-testid="up-next-prompt"
      role="dialog"
      aria-labelledby="up-next-title"
    >
      <button
        id="playNowBtn"
        ref={playBtnRef}
        type="button"
        className="up-next-play-btn focused"
        onClick={onPlayNow}
        onMouseEnter={() => {
          playBtnRef.current?.focus();
        }}
        aria-label={`${t("vod.playNow")} (${seconds}s)`}
      >
        {thumbnail ? (
          <img src={thumbnail} alt="" className="up-next-thumb-img" />
        ) : (
          <div className="up-next-thumb-fallback">
            <Icon name="play" />
          </div>
        )}
        <div className="up-next-scrim">
          <div className="up-next-ring-wrap">
            <svg
              className="up-next-ring"
              width="52"
              height="52"
              viewBox="0 0 56 56"
              aria-hidden="true"
            >
              <circle
                className="up-next-track"
                cx="28"
                cy="28"
                r="24"
                strokeWidth="3.5"
                fill="none"
              />
              <circle
                className="up-next-progress"
                cx="28"
                cy="28"
                r="24"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
                style={{
                  strokeDasharray: CIRCUMFERENCE,
                  strokeDashoffset: offset,
                  transition: animated ? "stroke-dashoffset 1s linear" : "none",
                }}
              />
            </svg>
            <span className="up-next-seconds">{seconds}s</span>
          </div>
          <div className="up-next-meta">
            <div className="up-next-meta-line">
              <span className="up-next-eyebrow">{t("vod.upNext")}</span>
              {hasEpMeta && (
                <span className="up-next-ep-meta">
                  S{season} E{episode}
                </span>
              )}
            </div>
            <div id="up-next-title" className="up-next-video-title up-next-ep-name">
              {title}
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}
