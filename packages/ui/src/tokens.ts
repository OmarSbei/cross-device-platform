/**
 * Design tokens shared by every surface.
 *
 * The brand block is intentionally data, not code: swap the values here (or
 * from the server's BRAND_* variables) to rebrand the product without
 * touching layouts.
 */

export interface BrandConfig {
  name: string;
  tagline: string;
  productLine: string;
}

export const brand: BrandConfig = {
  name: "Tessera",
  tagline: "Every screen. One game.",
  productLine: "Cross-device play",
};

export const colors = {
  ink: "#07080d",
  inkSoft: "#0b0d14",
  surface: "#0f1118",
  surfaceRaised: "#161a26",
  surfaceHover: "#1d2231",
  line: "rgba(255, 255, 255, 0.08)",
  lineStrong: "rgba(255, 255, 255, 0.16)",
  text: "#f4f5f8",
  textMuted: "#9aa0b4",
  textFaint: "#6b7288",
  primary: "#6e5bff",
  primaryDeep: "#4a36e0",
  primarySoft: "rgba(110, 91, 255, 0.16)",
  accent: "#c9f95b",
  accentInk: "#10130a",
  coral: "#ff7a5c",
  sky: "#57c6ff",
  mint: "#3ddc97",
  amber: "#ffc857",
  danger: "#ff5c7a",
} as const;

export const avatarPalette: Record<string, [string, string]> = {
  comet: ["#6e5bff", "#57c6ff"],
  lumen: ["#ffc857", "#ff7a5c"],
  nova: ["#ff5c7a", "#6e5bff"],
  pixel: ["#3ddc97", "#57c6ff"],
  prism: ["#c9f95b", "#3ddc97"],
  orbit: ["#57c6ff", "#6e5bff"],
  bloom: ["#ff7a5c", "#ffc857"],
  drift: ["#9aa0b4", "#6e5bff"],
  echo: ["#3ddc97", "#c9f95b"],
  flare: ["#ff7a5c", "#ff5c7a"],
  glow: ["#ffc857", "#c9f95b"],
  mint: ["#57c6ff", "#3ddc97"],
};

export function avatarGradient(id: string): string {
  const pair = avatarPalette[id] ?? avatarPalette["comet"] ?? ["#6e5bff", "#57c6ff"];
  const from = pair[0] ?? "#6e5bff";
  const to = pair[1] ?? "#57c6ff";
  return `linear-gradient(135deg, ${from}, ${to})`;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  fontFamily:
    '"Inter", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif',
  display: {
    fontSize: 44,
    lineHeight: 48,
    fontWeight: 700,
    letterSpacing: "-0.03em",
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 650,
    letterSpacing: "-0.02em",
  },
  body: { fontSize: 16, lineHeight: 24, fontWeight: 450 },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 600,
    letterSpacing: "0.08em",
  },
} as const;

export const motion = {
  fast: 120,
  base: 220,
  slow: 420,
  easeOut: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

/** TV/display breakpoints. */
export const tv = {
  minWidth: 900,
  hugeType: "clamp(2.4rem, 5vw, 5rem)",
} as const;
