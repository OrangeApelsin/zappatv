import { useCallback, useEffect, useRef } from "react";
import { useLocale } from "../../hooks/useLocale";
import { Icon } from "../Icon";

/**
 * The three controls every settings section is built from.
 *
 * They were defined inside Settings.tsx among the four sections that use them, which meant
 * the file described both the shape of a settings row and the whole of what is in one. They
 * are generic and they are shared, so they live on their own.
 */

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="settings-page-header">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
    </header>
  );
}

export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="settings-section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

export function SettingsListHeader({
  title,
  count,
  children,
}: {
  title: string;
  count?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="settings-list-header">
      <div className="settings-list-title">
        <h4>{title}</h4>
        {count && <span className="count">{count}</span>}
      </div>
      {children && <div className="settings-list-actions">{children}</div>}
    </div>
  );
}

export function Row({
  label,
  hint,
  children,
}: {
  label: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <div className="field-label">
        {label}
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      <div className="field-control">{children}</div>
    </div>
  );
}

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { readonly id: T; readonly label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const { direction } = useLocale();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const currentIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );
  const current = options[currentIndex] ?? options[0];

  const step = useCallback(
    (delta: -1 | 1) => {
      if (!options.length) return;
      const next = (currentIndex + delta + options.length) % options.length;
      const target = options[next];
      if (target) onChange(target.id);
    },
    [currentIndex, onChange, options],
  );

  const stepRef = useRef(step);
  stepRef.current = step;

  useEffect(() => {
    const el = buttonRef.current;
    if (!el) return;
    const onStep = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail;
      if (detail === -1 || detail === 1) stepRef.current(detail);
    };
    el.addEventListener("zappa:step", onStep);
    return () => el.removeEventListener("zappa:step", onStep);
  }, []);

  if (!current) return null;

  return (
    <button
      ref={buttonRef}
      type="button"
      className="choice-stepper"
      data-choice-stepper="true"
      aria-label={`${label}, ${current.label}`}
      onClick={() => step(1)}
    >
      <span
        className="choice-stepper-arrow prev"
        aria-hidden="true"
        onClick={(event) => {
          event.stopPropagation();
          step(-1);
        }}
      >
        <Icon name={direction === "rtl" ? "chevronRight" : "chevronLeft"} />
      </span>
      <span className="choice-stepper-value">{current.label}</span>
      <span
        className="choice-stepper-arrow next"
        aria-hidden="true"
        onClick={(event) => {
          event.stopPropagation();
          step(1);
        }}
      >
        <Icon name={direction === "rtl" ? "chevronLeft" : "chevronRight"} />
      </span>
    </button>
  );
}

export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { t } = useLocale();
  return (
    <button
      type="button"
      className={`switch ${value ? "on" : ""}`}
      aria-label={label}
      aria-pressed={value}
      onClick={() => onChange(!value)}
    >
      <span className="switch-track">
        <span className="switch-knob" />
      </span>
      <span>{value ? t("common.on") : t("common.off")}</span>
    </button>
  );
}
