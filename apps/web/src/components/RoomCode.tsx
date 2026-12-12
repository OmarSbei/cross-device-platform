export function RoomCode({ code, size = "md" }: { code: string; size?: "md" | "xl" }) {
  return (
    <span className={`room-code room-code--${size}`} aria-label={`Room code ${code}`}>
      {code.split("").map((character, index) => (
        <span key={`${character}-${index}`} className="room-code-char">
          {character}
        </span>
      ))}
    </span>
  );
}
