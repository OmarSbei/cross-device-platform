import { avatarPalette, brand, colors, radius, spacing } from "@tessera/ui/tokens";

export const theme = {
  colors,
  radius,
  spacing,
  brand,
};

export function avatarColor(id: string): string {
  const pair = avatarPalette[id] ?? avatarPalette.comet;
  return pair?.[0] ?? colors.primary;
}

export const typography = {
  display: { fontSize: 34, fontWeight: "800" as const, letterSpacing: -1 },
  title: { fontSize: 24, fontWeight: "700" as const, letterSpacing: -0.5 },
  heading: { fontSize: 18, fontWeight: "700" as const },
  body: { fontSize: 15, lineHeight: 22 },
  label: {
    fontSize: 11,
    fontWeight: "700" as const,
    letterSpacing: 1.2,
    textTransform: "uppercase" as const,
  },
};
