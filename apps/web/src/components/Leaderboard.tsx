import { Avatar, Badge } from "@tessera/ui";

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  avatar: string;
  score: number;
}

export function Leaderboard({
  entries,
  highlightId,
  limit,
  showScores = true,
}: {
  entries: LeaderboardEntry[];
  highlightId?: string;
  limit?: number;
  showScores?: boolean;
}) {
  const list = typeof limit === "number" ? entries.slice(0, limit) : entries;
  return (
    <ol className="leaderboard">
      {list.map((entry, index) => (
        <li
          key={entry.playerId}
          className={`leaderboard-row${highlightId === entry.playerId ? " is-you" : ""}`}
        >
          <span className="leaderboard-rank">
            {index === 0 ? "1" : index + 1}
          </span>
          <Avatar id={entry.avatar} name={entry.name} size={34} />
          <span className="leaderboard-name">
            {entry.name}
            {highlightId === entry.playerId ? <Badge tone="primary">You</Badge> : null}
          </span>
          {showScores ? (
            <span className="leaderboard-score">{entry.score.toLocaleString()}</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
