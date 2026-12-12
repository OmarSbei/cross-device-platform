import { useCallback, useEffect, useState } from "react";
import type { GameCatalogEntry } from "@tessera/contracts";
import { SERVER_URL } from "./serverUrl";

interface CatalogState {
  games: GameCatalogEntry[] | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useCatalog(): CatalogState {
  const [games, setGames] = useState<GameCatalogEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${SERVER_URL}/api/games`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Server replied ${response.status}`);
        return (await response.json()) as GameCatalogEntry[];
      })
      .then((list) => {
        if (!cancelled) setGames(list);
      })
      .catch(() => {
        if (!cancelled) {
          setError("The game library could not load. Check that the server is running.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { games, loading, error, reload };
}
