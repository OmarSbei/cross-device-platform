import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "tessera.token";
const NAME_KEY = "tessera.name";
const STATS_KEY = "tessera.stats";

export interface PlayerStats {
  gamesPlayed: number;
  bestScore: number;
  totalPoints: number;
}

const EMPTY_STATS: PlayerStats = { gamesPlayed: 0, bestScore: 0, totalPoints: 0 };

export async function getToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage failures
  }
}

export async function getName(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(NAME_KEY)) ?? "";
  } catch {
    return "";
  }
}

export async function saveName(name: string): Promise<void> {
  try {
    await AsyncStorage.setItem(NAME_KEY, name.trim());
  } catch {
    // ignore
  }
}

export async function getStats(): Promise<PlayerStats> {
  try {
    const raw = await AsyncStorage.getItem(STATS_KEY);
    if (!raw) return EMPTY_STATS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return EMPTY_STATS;
    const candidate = parsed as Partial<PlayerStats>;
    return {
      gamesPlayed: Number(candidate.gamesPlayed) || 0,
      bestScore: Number(candidate.bestScore) || 0,
      totalPoints: Number(candidate.totalPoints) || 0,
    };
  } catch {
    return EMPTY_STATS;
  }
}

export async function recordResult(score: number): Promise<PlayerStats> {
  const current = await getStats();
  const next: PlayerStats = {
    gamesPlayed: current.gamesPlayed + 1,
    bestScore: Math.max(current.bestScore, score),
    totalPoints: current.totalPoints + score,
  };
  try {
    await AsyncStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
