import { useCallback, useEffect, useState } from "react";
import type { GameCatalogEntry } from "@tessera/contracts";
import { SERVER_URL } from "./config";

export function useCatalog() {
  const [games, setGames] = useState<GameCatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    fetch(`${SERVER_URL}/api/games`)
      .then(async (response) => {
        if (!response.ok) throw new Error("bad status");
        return (await response.json()) as GameCatalogEntry[];
      })
      .then((list) => {
        if (!cancelled) setGames(list);
      })
      .catch(() => {
        if (!cancelled) setError("Can't load the library. Check that the server is running.");
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  return {
    games,
    error,
    reload: useCallback(() => setNonce((value) => value + 1), []),
  };
}
