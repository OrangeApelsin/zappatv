import { useLayoutEffect, useRef } from "react";
import type React from "react";
import type {
  SubtitleAlign,
  SubtitleBackdrop,
  SubtitleBackdropWidth,
  SubtitleColor,
  SubtitleHorizontalPosition,
  SubtitlePosition,
  SubtitleShadow,
  SubtitleSize,
} from "../stores/settings";

export interface SubtitlePresentation {
  subtitleSize: SubtitleSize;
  subtitleColor: SubtitleColor;
  subtitleBackdrop: SubtitleBackdrop;
  subtitleBackdropWidth: SubtitleBackdropWidth;
  subtitleShadow: SubtitleShadow;
  subtitleAlign: SubtitleAlign;
  subtitleHorizontalPosition: SubtitleHorizontalPosition;
  subtitlePosition: SubtitlePosition;
}

/** Builds the CSS class string shared by the playback subtitle overlay and Settings live preview. */
export function subtitleOverlayClasses(
  options: SubtitlePresentation,
  extraClass?: string,
): string {
  const base =
    `subtitle-overlay size-${options.subtitleSize} color-${options.subtitleColor} ` +
    `backdrop-${options.subtitleBackdrop} backdrop-width-${options.subtitleBackdropWidth} ` +
    `shadow-${options.subtitleShadow} align-${options.subtitleAlign} ` +
    `hpos-${options.subtitleHorizontalPosition} pos-${options.subtitlePosition}`;
  return extraClass ? `${base} ${extraClass}` : base;
}

/**
 * When a fixed backdrop width (30%–60%) wraps a cue beyond two rows, widen the
 * backdrop just enough (within safe margins) so the cue stays on at most two rows
 * whenever widening actually reduces line count.
 */
export function fitBackdropToTwoRows(el: HTMLElement, widthMode: SubtitleBackdropWidth): void {
  el.style.width = "";
  el.style.maxWidth = "";
  if (widthMode === "fit") return;

  const parent = el.parentElement;
  if (!parent) return;

  const style = window.getComputedStyle(el);
  const fontSize = parseFloat(style.fontSize);
  let lineHeight = parseFloat(style.lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) {
    lineHeight = Number.isFinite(fontSize) && fontSize > 0 ? fontSize * 1.35 : 0;
  }
  if (lineHeight <= 0) return;

  const padTop = parseFloat(style.paddingTop) || 0;
  const padBottom = parseFloat(style.paddingBottom) || 0;
  const twoRowMaxHeight = Math.ceil(lineHeight * 2 + padTop + padBottom + 4);
  const initialHeight = el.scrollHeight;
  if (initialHeight <= twoRowMaxHeight) return;

  const minWidth = el.getBoundingClientRect().width || el.offsetWidth;
  const parentWidth = parent.getBoundingClientRect().width || parent.clientWidth;
  const isPreview = el.classList.contains("subtitle-preview-cue");
  const safeX = isPreview
    ? 20
    : parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--safe-x")) ||
      48;
  const maxAllowed = Math.floor(Math.max(minWidth, parentWidth - safeX * 2));
  if (minWidth <= 0 || maxAllowed <= minWidth + 1) return;

  el.style.maxWidth = `${maxAllowed}px`;
  el.style.width = `${maxAllowed}px`;
  const bestPossibleHeight = el.scrollHeight;

  if (bestPossibleHeight >= initialHeight) {
    el.style.width = "";
    el.style.maxWidth = "";
    return;
  }

  const targetHeight = Math.max(twoRowMaxHeight, bestPossibleHeight);
  let lo = Math.ceil(minWidth);
  let hi = maxAllowed;
  let bestWidth = hi;
  for (let i = 0; i < 10 && lo <= hi; i += 1) {
    const mid = Math.floor((lo + hi) / 2);
    el.style.width = `${mid}px`;
    if (el.scrollHeight <= targetHeight) {
      bestWidth = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  el.style.width = `${bestWidth}px`;
}

export function SubtitleOverlay({
  text,
  options,
  preview = false,
  ariaLive,
}: {
  text: string;
  options: SubtitlePresentation;
  preview?: boolean;
  ariaLive?: "polite" | "off";
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const className = subtitleOverlayClasses(
    options,
    preview ? "subtitle-preview-cue" : undefined,
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    fitBackdropToTwoRows(el, options.subtitleBackdropWidth);
  }, [
    text,
    preview,
    options.subtitleSize,
    options.subtitleColor,
    options.subtitleBackdrop,
    options.subtitleBackdropWidth,
    options.subtitleShadow,
    options.subtitleAlign,
    options.subtitleHorizontalPosition,
    options.subtitlePosition,
  ]);

  return (
    <div ref={ref} className={className} aria-live={ariaLive}>
      <SubtitleRenderer text={text} />
    </div>
  );
}

interface SubtitleRendererProps {
  text: string;
}

interface FormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

/**
 * Decodes standard HTML entities in subtitle cues.
 */
function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/**
 * Renders subtitle cues while obeying formatting tags (<br>, <b>, <i>, <u>, <font color="...">)
 * and stripping any unhandled tags without allowing raw markup tags to leak into the UI.
 */
export function SubtitleRenderer({ text }: SubtitleRendererProps): React.JSX.Element | null {
  if (!text) return null;

  const tagRegex = /<(\/?)([\w-]+)([^>]*)>/gi;
  const nodes: React.ReactNode[] = [];

  let lastIndex = 0;
  const state: FormatState = { bold: false, italic: false, underline: false };
  const colorStack: string[] = [];
  let keyCount = 0;

  const pushText = (rawText: string) => {
    if (!rawText) return;
    const decoded = decodeEntities(rawText);
    const lines = decoded.split(/\r?\n/);
    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) {
        nodes.push(<br key={`br-${keyCount++}`} />);
      }
      if (line.length > 0) {
        const style: React.CSSProperties = {};
        if (state.bold) style.fontWeight = "bold";
        if (state.italic) style.fontStyle = "italic";
        if (state.underline) style.textDecoration = "underline";
        if (colorStack.length > 0) style.color = colorStack[colorStack.length - 1];

        if (Object.keys(style).length > 0) {
          nodes.push(
            <span key={`span-${keyCount++}`} style={style}>
              {line}
            </span>,
          );
        } else {
          nodes.push(line);
        }
      }
    });
  };

  let match = tagRegex.exec(text);
  while (match !== null) {
    const [, isClosing, rawTagName, rawAttrs] = match;
    const tagStart = match.index;

    if (tagStart > lastIndex) {
      pushText(text.slice(lastIndex, tagStart));
    }
    lastIndex = tagRegex.lastIndex;

    const tagName = rawTagName.toLowerCase();

    if (tagName === "br") {
      nodes.push(<br key={`br-${keyCount++}`} />);
    } else if (tagName === "b" || tagName === "strong") {
      state.bold = !isClosing;
    } else if (tagName === "i" || tagName === "em") {
      state.italic = !isClosing;
    } else if (tagName === "u") {
      state.underline = !isClosing;
    } else if (tagName === "font") {
      if (isClosing) {
        colorStack.pop();
      } else {
        const colorMatch = /color=["']?([^"'\s>]+)["']?/i.exec(rawAttrs);
        if (colorMatch?.[1]) {
          colorStack.push(colorMatch[1]);
        }
      }
    }

    match = tagRegex.exec(text);
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return <>{nodes}</>;
}
