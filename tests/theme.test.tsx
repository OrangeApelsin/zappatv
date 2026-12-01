import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";

describe("Aqua Translucent Flagship Theme (TICKET-801)", () => {
  const tokensCss = readFileSync("src/styles/tokens.css", "utf8");

  test("defines deep oceanic background colors", () => {
    expect(tokensCss).toContain("--bg: #0a0c0f;");
    expect(tokensCss).toContain("--bg-2: #0f131a;");
    expect(tokensCss).toContain("--bg-3: #161a23;");
  });

  test("defines frosted glass translucent overlays", () => {
    expect(tokensCss).toContain("--surface-1: rgba(15, 19, 26, 0.88);");
    expect(tokensCss).toContain("--surface-2: rgba(22, 26, 35, 0.92);");
    expect(tokensCss).toContain("--surface-3: rgba(30, 36, 48, 0.94);");
    expect(tokensCss).toContain("--over-video: rgba(10, 12, 15, 0.90);");
  });

  test("defines electric blue accents, neon glow, and secondary hue", () => {
    expect(tokensCss).toContain("--accent: #4c8dff;");
    expect(tokensCss).toContain("--accent-dim: #1f3a66;");
    expect(tokensCss).toContain("--accent-wash: rgba(76, 141, 255, 0.22);");
    expect(tokensCss).toContain("--glow: rgba(76, 141, 255, 0.12);");
    expect(tokensCss).toContain("--hue2: #8c5cff;");
  });

  test("defines inverted solid light focus with hairline border lift", () => {
    expect(tokensCss).toContain("--focus: #ffffff;");
    expect(tokensCss).toContain("--on-focus: #0a0c0f;");
    expect(tokensCss).toContain("inset 0 0 0 1px rgba(76, 141, 255, 0.16)");
  });
});

describe("Reely Midnight Theme & #5EEAD4 Hover/Focus (TICKET-2601)", () => {
  const tokensCss = readFileSync("src/styles/tokens.css", "utf8");
  const appCss = readFileSync("src/styles/app.css", "utf8");

  test("defines Reely Midnight colors from docs/theme.md and #5EEAD4 hover/focus accent", () => {
    expect(tokensCss).toContain('html[data-theme="reely"]');
    expect(tokensCss).toContain("--bg: #0b0a14;");
    expect(tokensCss).toContain("--bg-2: #161526;");
    expect(tokensCss).toContain("--accent: #ff2a7a;");
    expect(tokensCss).toContain("--focus: #5eead4;");
    expect(tokensCss).toContain("--hover-accent: #5eead4;");
    expect(tokensCss).toContain("--on-focus: #0b0a14;");
    expect(appCss).toContain('html[data-theme="reely"]');
  });
});

describe("Reely Magenta Theme (ZappaTV-android Parity, TICKET-2609)", () => {
  const tokensCss = readFileSync("src/styles/tokens.css", "utf8");
  const appCss = readFileSync("src/styles/app.css", "utf8");

  test("defines Reely Magenta palette matching Android ReelyColorPalette", () => {
    expect(tokensCss).toContain('html[data-theme="reely-magenta"]');
    expect(tokensCss).toContain("--reely-magenta: #ff2a7a;");
    expect(tokensCss).toContain("--reely-coral: #ff4e33;");
    expect(tokensCss).toContain("--reely-spotlight: #1fd8f1;");
    expect(tokensCss).toContain("--reely-marquee: #ffc53d;");
    expect(tokensCss).toContain("--reely-ambient-glow:");
    expect(appCss).toContain('html[data-theme="reely-magenta"]');
    expect(appCss).toContain("text-decoration: none;");
  });
});

describe("Theme-Driven Colorful Icons (TICKET-2610)", () => {
  const tokensCss = readFileSync("src/styles/tokens.css", "utf8");
  const appCss = readFileSync("src/styles/app.css", "utf8");

  test("defines semantic icon palette tokens for all themes and colorful icon selectors", () => {
    expect(tokensCss.match(/--icon-blue:/g)?.length).toBeGreaterThanOrEqual(3);
    expect(tokensCss.match(/--icon-pink:/g)?.length).toBeGreaterThanOrEqual(3);
    expect(tokensCss.match(/--icon-green:/g)?.length).toBeGreaterThanOrEqual(3);
    expect(tokensCss.match(/--icon-gold:/g)?.length).toBeGreaterThanOrEqual(3);
    expect(appCss).toContain(".vod-cat-icon-star");
    expect(appCss).toContain(".vod-cat-icon-resume");
    expect(appCss).toMatch(/\.vod-tab\s+\.icon\s*\{[^}]*margin-right:\s*10px;/);
  });
});

describe("Flat Button & Control Styling Across Non-Home Screens (TICKET-2615)", () => {
  const appCss = readFileSync("src/styles/app.css", "utf8");

  test("flattens non-Home buttons, steppers, pickers, and tabs while excluding .home-btn and Home panels", () => {
    expect(appCss).toContain(".btn:not(.home-btn):not(.home-header-btn)");
    expect(appCss).toContain(".choice-stepper,");
    expect(appCss).toContain(".option-picker-current,");
    expect(appCss).toContain("text-shadow: 0 0 14px var(--focus-ring);");
  });
});
