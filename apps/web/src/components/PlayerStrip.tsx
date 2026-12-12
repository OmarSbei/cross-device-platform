import { Avatar } from "@tessera/ui";
import type { PublicPlayer } from "@tessera/contracts";

export function PlayerStrip({ players }: { players: PublicPlayer[] }) {
  return (
    <ul className="player-strip">
      {players.map((player) => (
        <li
          key={player.id}
          className={`player-chip${player.connected ? "" : " is-offline"}`}
        >
          <Avatar id={player.avatar} name={player.name} size={30} />
          <span>{player.name}</span>
          {player.roles.includes("display") ? (
            <span className="player-chip-screen" title="Connected screen">
              ▣
            </span>
          ) : null}
          {player.isCreator ? (
            <span className="player-chip-host" title="Host">
              ★
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
