import {
  PREFERRED_LANGUAGES,
  type PreferredLanguage,
  SUBTITLE_ALIGNS,
  type SubtitleAlign,
  SUBTITLE_BACKDROPS,
  type SubtitleBackdrop,
  SUBTITLE_BACKDROP_WIDTHS,
  type SubtitleBackdropWidth,
  SUBTITLE_COLORS,
  type SubtitleColor,
  SUBTITLE_HORIZONTAL_POSITIONS,
  type SubtitleHorizontalPosition,
  SUBTITLE_POSITIONS,
  type SubtitlePosition,
  SUBTITLE_SHADOWS,
  type SubtitleShadow,
  SUBTITLE_SIZES,
  type SubtitleSize,
  useSettings,
} from "../../stores/settings";
import { useLocale } from "../../hooks/useLocale";
import type { MessageKey } from "../../services/locale";
import { SubtitleOverlay } from "../SubtitleRenderer";
import { OptionPicker } from "../OptionPicker";
import { Choice, PageHeader, Row } from "./Field";

function translatedOptions<T extends readonly { id: string; label: MessageKey }[]>(
  items: T,
  t: (key: MessageKey) => string,
) {
  return items.map((opt) => ({ id: opt.id, label: t(opt.label) }));
}

function findLabel<T extends readonly { id: string; label: MessageKey }[]>(
  items: T,
  id: string,
  t: (key: MessageKey) => string,
): string {
  const match = items.find((opt) => opt.id === id) ?? items[0];
  return t(match.label);
}

/**
 * Dedicated Subtitles settings section with a live visual preview card and all
 * language, styling, justification, and vertical placement controls.
 */
export function Subtitles() {
  const s = useSettings();
  const { t } = useLocale();

  const sizeOptions = translatedOptions(SUBTITLE_SIZES, t);
  const colorOptions = translatedOptions(SUBTITLE_COLORS, t);
  const backdropOptions = translatedOptions(SUBTITLE_BACKDROPS, t);
  const backdropWidthOptions = translatedOptions(SUBTITLE_BACKDROP_WIDTHS, t);
  const shadowOptions = translatedOptions(SUBTITLE_SHADOWS, t);
  const alignOptions = translatedOptions(SUBTITLE_ALIGNS, t);
  const horizontalPositionOptions = translatedOptions(SUBTITLE_HORIZONTAL_POSITIONS, t);
  const positionOptions = translatedOptions(SUBTITLE_POSITIONS, t);

  const previewSummary = [
    findLabel(SUBTITLE_SIZES, s.subtitleSize, t),
    findLabel(SUBTITLE_COLORS, s.subtitleColor, t),
    findLabel(SUBTITLE_BACKDROPS, s.subtitleBackdrop, t),
    findLabel(SUBTITLE_POSITIONS, s.subtitlePosition, t),
  ].join(" · ");

  return (
    <>
      <PageHeader title={t("settings.subtitles")} />
      <section className="subtitle-preview-card" aria-label={t("settings.subtitlePreviewLabel")}>
        <div className="subtitle-preview-head">
          <span className="subtitle-preview-title">{t("settings.subtitlePreviewLabel")}</span>
          <span className="subtitle-preview-meta">{previewSummary}</span>
        </div>
        <div className="subtitle-preview-stage">
          <SubtitleOverlay
            text={t("settings.subtitlePreviewSample")}
            preview={true}
            options={{
              subtitleSize: s.subtitleSize,
              subtitleColor: s.subtitleColor,
              subtitleBackdrop: s.subtitleBackdrop,
              subtitleBackdropWidth: s.subtitleBackdropWidth,
              subtitleShadow: s.subtitleShadow,
              subtitleAlign: s.subtitleAlign,
              subtitleHorizontalPosition: s.subtitleHorizontalPosition,
              subtitlePosition: s.subtitlePosition,
            }}
          />
        </div>
      </section>

      <Row
        label={t("settings.preferredSubtitleLanguage")}
        hint={t("settings.preferredSubtitleLanguageHint")}
      >
        <OptionPicker
          id="pref-sub-lang"
          label={t("settings.preferredSubtitleLanguage")}
          options={PREFERRED_LANGUAGES.map((l) => ({
            value: l.id,
            label: t(l.label),
          }))}
          value={s.preferredSubtitleLanguage}
          onChange={(id) => s.set("preferredSubtitleLanguage", id as PreferredLanguage)}
        />
      </Row>
      <Row label={t("settings.subtitleSize")} hint={t("settings.subtitleSizeHint")}>
        <Choice
          label={t("settings.subtitleSize")}
          options={sizeOptions}
          value={s.subtitleSize}
          onChange={(id) => s.set("subtitleSize", id as SubtitleSize)}
        />
      </Row>
      <Row label={t("settings.subtitleColor")} hint={t("settings.subtitleColorHint")}>
        <Choice
          label={t("settings.subtitleColor")}
          options={colorOptions}
          value={s.subtitleColor}
          onChange={(id) => s.set("subtitleColor", id as SubtitleColor)}
        />
      </Row>
      <Row label={t("settings.subtitleBackdrop")} hint={t("settings.subtitleBackdropHint")}>
        <Choice
          label={t("settings.subtitleBackdrop")}
          options={backdropOptions}
          value={s.subtitleBackdrop}
          onChange={(id) => s.set("subtitleBackdrop", id as SubtitleBackdrop)}
        />
      </Row>
      <Row
        label={t("settings.subtitleBackdropWidth")}
        hint={t("settings.subtitleBackdropWidthHint")}
      >
        <Choice
          label={t("settings.subtitleBackdropWidth")}
          options={backdropWidthOptions}
          value={s.subtitleBackdropWidth}
          onChange={(id) => s.set("subtitleBackdropWidth", id as SubtitleBackdropWidth)}
        />
      </Row>
      <Row label={t("settings.subtitleShadow")} hint={t("settings.subtitleShadowHint")}>
        <Choice
          label={t("settings.subtitleShadow")}
          options={shadowOptions}
          value={s.subtitleShadow}
          onChange={(id) => s.set("subtitleShadow", id as SubtitleShadow)}
        />
      </Row>
      <Row label={t("settings.subtitleAlign")} hint={t("settings.subtitleAlignHint")}>
        <Choice
          label={t("settings.subtitleAlign")}
          options={alignOptions}
          value={s.subtitleAlign}
          onChange={(id) => s.set("subtitleAlign", id as SubtitleAlign)}
        />
      </Row>
      <Row
        label={t("settings.subtitleHorizontalPosition")}
        hint={t("settings.subtitleHorizontalPositionHint")}
      >
        <Choice
          label={t("settings.subtitleHorizontalPosition")}
          options={horizontalPositionOptions}
          value={s.subtitleHorizontalPosition}
          onChange={(id) =>
            s.set("subtitleHorizontalPosition", id as SubtitleHorizontalPosition)
          }
        />
      </Row>
      <Row label={t("settings.subtitlePosition")} hint={t("settings.subtitlePositionHint")}>
        <Choice
          label={t("settings.subtitlePosition")}
          options={positionOptions}
          value={s.subtitlePosition}
          onChange={(id) => s.set("subtitlePosition", id as SubtitlePosition)}
        />
      </Row>
    </>
  );
}
