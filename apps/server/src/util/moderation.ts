/**
 * Small display-name filter. It blocks the obvious abuse that a public party
 * game attracts without pretending to be a full moderation system.
 */
const BLOCKED = [
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "rape",
  "kys",
  "nazi",
  "hitler",
];

const LEET: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
};

export function moderateName(
  name: string,
): { ok: true } | { ok: false; reason: string } {
  const normalized = name
    .toLowerCase()
    .replace(/[013457@$]/g, (char) => LEET[char] ?? char)
    .replace(/[^a-z]/g, "");
  for (const word of BLOCKED) {
    if (normalized.includes(word)) {
      return { ok: false, reason: "This name contains blocked language" };
    }
  }
  if (/^https?:|www\./i.test(name)) {
    return { ok: false, reason: "Links are not allowed in names" };
  }
  return { ok: true };
}
