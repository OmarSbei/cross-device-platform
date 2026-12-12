import { useEffect, useMemo, useRef, useState } from "react";
import {
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { GameCatalogEntry } from "@tessera/contracts";
import type { TriviaControllerState } from "@tessera/game-trivia";
import type { GuessControllerState } from "@tessera/game-guess";
import type { WolvesControllerState } from "@tessera/game-wolves";
import {
  Avatar,
  Btn,
  Card,
  ErrorNote,
  Loading,
  Pill,
  Screen,
  SectionLabel,
} from "../components/ui";
import { useRoom } from "../lib/useRoom";
import { useCatalog } from "../lib/useCatalog";
import { getName, saveName } from "../lib/storage";
import type { RootStackParamList } from "../navigation";
import { theme, typography } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Room">;

export function RoomScreen({ route, navigation }: Props) {
  const mode = route.params.mode ?? "join";
  const { code, gameId } = route.params;
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    void getName().then((stored) => {
      const trimmed = stored.trim();
      if (trimmed) setName(trimmed);
      else if (mode === "create") setName("Player");
      else setName("");
    });
  }, [mode]);

  if (name === null) {
    return (
      <Screen>
        <Loading label="Joining the room…" />
      </Screen>
    );
  }

  if (name.length === 0) {
    return (
      <Screen scroll>
        <Card>
          <Pill label="Almost in" tone="accent" />
          <Text style={styles.title}>What should we call you?</Text>
          <Text style={styles.body}>
            This name shows on the shared screen. You can play as a guest.
          </Text>
          <TextInput
            style={styles.nameInput}
            value={draft}
            onChangeText={(value) => setDraft(value.slice(0, 20))}
            placeholder="Your name"
            placeholderTextColor={theme.colors.textFaint}
            maxLength={20}
            autoFocus
            accessibilityLabel="Your name"
          />
          <Btn
            label={code ? `Join room ${code}` : "Join room"}
            disabled={draft.trim().length === 0}
            onPress={() => {
              const trimmed = draft.trim();
              if (!trimmed) return;
              void saveName(trimmed).then(() => setName(trimmed));
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <RoomSession
      mode={mode}
      initialCode={code}
      gameId={gameId}
      name={name}
      onExit={() => navigation.popToTop()}
    />
  );
}

function useNow(interval = 250): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

function RoomSession({
  mode,
  initialCode,
  gameId,
  name,
  onExit,
}: {
  mode: "create" | "join";
  initialCode?: string;
  gameId?: string;
  name: string;
  onExit: () => void;
}) {
  const room = useRoom({ mode, code: initialCode, roles: ["player"], name });
  const catalog = useCatalog();
  const [error, setError] = useState<string | null>(null);
  const autoSelected = useRef(false);
  const now = useNow();
  const view = room.view;
  const code = view?.room.code ?? initialCode ?? "";
  const currentGameId = view?.room.gameId;
  const rawController = view?.game?.controller;
  const isTriviaLike =
    !!currentGameId &&
    currentGameId !== "quick-guess" &&
    currentGameId !== "wolves-classic";
  const controller = isTriviaLike
    ? (rawController as TriviaControllerState | undefined)
    : undefined;
  const guessController =
    currentGameId === "quick-guess"
      ? (rawController as GuessControllerState | undefined)
      : undefined;
  const wolvesController =
    currentGameId === "wolves-classic"
      ? (rawController as WolvesControllerState | undefined)
      : undefined;
  const serverOffset = useMemo(
    () => (view ? view.serverNow - Date.now() : 0),
    [view],
  );

  const selectGame = room.selectGame;

  useEffect(() => {
    if (autoSelected.current || !gameId || !view) return;
    if (view.room.status !== "lobby" || view.room.gameId) return;
    if (!view.you?.isCreator) return;
    autoSelected.current = true;
    void selectGame(gameId).then((response) => {
      if (!response.ok) setError(response.message);
    });
  }, [gameId, view, selectGame]);

  const leave = async () => {
    await room.leave();
    onExit();
  };

  const shareCode = () => {
    void Share.share({
      message: `Join my Tessera room with code ${code}. Open the game screen and enter it on your phone.`,
    });
  };

  const selectedGame =
    catalog.games?.find((game) => game.id === view?.room.gameId) ?? null;
  const playing = view?.room.status === "playing";
  const finished = view?.room.status === "finished";

  if (room.error) {
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={onExit} phase={room.phase} />
        <Card>
          <Pill label={room.error.code.replace(/_/g, " ")} tone="danger" />
          <Text style={styles.title}>Can&apos;t join this room</Text>
          <Text style={styles.body}>{room.error.message}</Text>
          <Btn label="Back to home" onPress={onExit} />
        </Card>
      </Screen>
    );
  }

  if (!view) {
    return (
      <Screen>
        <Loading label={mode === "create" ? "Creating your room…" : `Joining ${code}…`} />
      </Screen>
    );
  }

  if (playing && controller) {
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        {error ? <ErrorNote message={error} /> : null}
        <Controller
          state={controller}
          now={now}
          serverOffset={serverOffset}
          playerName={view.you?.name ?? name}
          onAnswer={async (choice) => {
            setError(null);
            const response = await room.answer(controller.round, choice);
            if (!response.ok) setError(response.message);
            return response.ok;
          }}
        />
      </Screen>
    );
  }

  if (playing && guessController) {
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        {error ? <ErrorNote message={error} /> : null}
        <GuessPad
          state={guessController}
          now={now}
          serverOffset={serverOffset}
          playerName={view.you?.name ?? name}
          onAnswer={async (choice) => {
            setError(null);
            const response = await room.answer(guessController.round, choice);
            if (!response.ok) setError(response.message);
            return response.ok;
          }}
        />
      </Screen>
    );
  }

  if (playing && wolvesController) {
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        {error ? <ErrorNote message={error} /> : null}
        <WolvesPad
          state={wolvesController}
          now={now}
          serverOffset={serverOffset}
          playerName={view.you?.name ?? name}
          onAction={async (type, targetId) => {
            setError(null);
            const response = await room.action(type, { targetId });
            if (!response.ok) setError(response.message);
            return response.ok;
          }}
        />
      </Screen>
    );
  }

  if (finished && wolvesController) {
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        <WolvesPad
          state={wolvesController}
          now={now}
          serverOffset={serverOffset}
          playerName={view.you?.name ?? name}
          onAction={async () => false}
        />
        {view.you?.isCreator ? (
          <Btn label="Start a rematch" onPress={() => void room.rematch()} />
        ) : null}
        <Btn variant="ghost" label="Leave room" onPress={() => void leave()} />
      </Screen>
    );
  }

  if (finished && guessController) {
    const results = guessController.results;
    const rank =
      results?.ranking.find((entry) => entry.playerId === view.you?.id)?.rank ?? 1;
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        <Card>
          <Pill label="Final results" tone="accent" />
          <Text style={styles.title}>
            {rank === 1 ? "You win!" : `You finished ${rank}`}
          </Text>
          <Text style={styles.score}>
            {guessController.myScore.toLocaleString()}
            <Text style={styles.scoreUnit}> points</Text>
          </Text>
          {results ? (
            <LeaderboardView entries={results.ranking} highlightId={view.you?.id} />
          ) : null}
          {view.you?.isCreator ? (
            <Btn label="Start a rematch" onPress={() => void room.rematch()} />
          ) : (
            <Text style={styles.body}>The host can start a rematch.</Text>
          )}
          <Btn variant="ghost" label="Leave room" onPress={() => void leave()} />
        </Card>
      </Screen>
    );
  }

  if (finished && controller) {
    const rank =
      controller.results?.ranking.find((entry) => entry.playerId === view.you?.id)
        ?.rank ?? 1;
    return (
      <Screen scroll>
        <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
        <Card>
          <Pill label="Final results" tone="accent" />
          <Text style={styles.title}>
            {rank === 1 ? "You win!" : `You finished ${rank}`}
          </Text>
          <Text style={styles.score}>
            {controller.myScore.toLocaleString()}
            <Text style={styles.scoreUnit}> points</Text>
          </Text>
          <LeaderboardView entries={controller.leaderboard} highlightId={view.you?.id} />
          {view.you?.isCreator ? (
            <Btn label="Start a rematch" onPress={() => void room.rematch()} />
          ) : (
            <Text style={styles.body}>The host can start a rematch.</Text>
          )}
          <Btn variant="ghost" label="Leave room" onPress={() => void leave()} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <TopBar code={code} onLeave={() => void leave()} phase={room.phase} />
      {room.phase === "reconnecting" ? (
        <Pill label="Reconnecting…" tone="warning" />
      ) : null}
      {error ? <ErrorNote message={error} /> : null}

      <Card>
        <Pill label="Lobby" tone="accent" />
        <Text style={styles.title}>You&apos;re in.</Text>
        <Text style={styles.body}>
          Keep this screen open. The host starts the game when everyone is ready.
        </Text>
        <View style={styles.codeRow}>
          <Text style={styles.codeLabel}>Room</Text>
          <Text style={styles.code}>{code}</Text>
        </View>
        <Btn small variant="secondary" label="Share the code" onPress={shareCode} />
      </Card>

      <Card>
        <SectionLabel>In the room ({view.room.players.length})</SectionLabel>
        <View style={styles.players}>
          {view.room.players.map((player) => (
            <View
              key={player.id}
              style={[styles.playerChip, player.connected ? null : styles.offline]}
            >
              <Avatar id={player.avatar} name={player.name} size={26} />
              <Text style={styles.playerName}>{player.name}</Text>
              {player.isCreator ? <Text style={styles.hostStar}>★</Text> : null}
            </View>
          ))}
        </View>
      </Card>

      {selectedGame ? (
        <Card>
          <View style={styles.gameHead}>
            <Text style={styles.gameTitle}>{selectedGame.name}</Text>
            <Pill label={`${selectedGame.estimatedMinutes} min`} tone="neutral" />
          </View>
          <Text style={styles.body}>{selectedGame.tagline}</Text>
          {selectedGame.rules.map((rule, index) => (
            <Text key={rule} style={styles.rule}>
              {index + 1}. {rule}
            </Text>
          ))}
        </Card>
      ) : null}

      {view.you?.isCreator ? (
        <HostControls
          view={view}
          games={catalog.games}
          onSelect={async (id, settings) => {
            setError(null);
            const response = await room.selectGame(id, settings);
            if (!response.ok) setError(response.message);
            return response.ok;
          }}
          onStart={async () => {
            setError(null);
            const response = await room.startGame();
            if (!response.ok) setError(response.message);
            return response.ok;
          }}
        />
      ) : (
        <Text style={styles.waiting}>
          {selectedGame
            ? "Waiting for the host to start…"
            : "Waiting for the host to choose a game…"}
        </Text>
      )}

      <Btn variant="ghost" label="Leave room" onPress={() => void leave()} />
    </Screen>
  );
}

function GuessPad({
  state,
  now,
  serverOffset,
  playerName,
  onAnswer,
}: {
  state: GuessControllerState;
  now: number;
  serverOffset: number;
  playerName: string;
  onAnswer: (choice: number) => Promise<boolean>;
}) {
  const question = state.question;
  const revealed = state.phase !== "question";
  const seconds = Math.ceil(
    Math.max(0, state.phaseEndsAt - (now + serverOffset)) / 1000,
  );
  if (!question) return <Card><Text style={styles.body}>Waiting…</Text></Card>;
  return (
    <View style={pad.wrap}>
      <View style={pad.head}>
        <Text style={pad.label}>QUICK GUESS · {state.round}/{state.totalRounds}</Text>
        <Text style={pad.timer}>{revealed ? "—" : `${seconds}s`}</Text>
      </View>
      <Text style={pad.name}>{playerName}</Text>
      <Text style={pad.question}>{question.text}</Text>
      {question.choices.map((choice, index) => {
        const selected = state.myChoice === index;
        const correct = revealed && state.correctIndex === index;
        return (
          <Btn
            key={choice}
            label={`${String.fromCharCode(65 + index)} · ${choice}`}
            variant={correct ? "accent" : selected ? "primary" : "secondary"}
            disabled={state.hasAnswered || revealed}
            onPress={() => void onAnswer(index)}
          />
        );
      })}
      {revealed ? (
        <Card>
          <Text style={pad.resultTitle}>
            {state.isCorrect ? "You are a winner" : "Not this time"}
          </Text>
          {state.winners && state.winners.length > 0 ? (
            <Text style={styles.body}>Winners: {state.winners.join(", ")}</Text>
          ) : null}
          {state.fact ? <Text style={styles.body}>{state.fact}</Text> : null}
          <Text style={styles.body}>Score {state.myScore.toLocaleString()}</Text>
        </Card>
      ) : null}
    </View>
  );
}

function WolvesPad({
  state,
  now,
  serverOffset,
  playerName,
  onAction,
}: {
  state: WolvesControllerState;
  now: number;
  serverOffset: number;
  playerName: string;
  onAction: (type: "night" | "vote", targetId: string) => Promise<boolean>;
}) {
  const seconds = Math.ceil(
    Math.max(0, state.phaseEndsAt - (now + serverOffset)) / 1000,
  );
  const finished = state.phase === "finished";
  const won = finished
    ? state.winner === "wolves"
      ? state.role === "werewolf"
      : state.role !== "werewolf"
    : false;
  return (
    <View style={pad.wrap}>
      <Card>
        <Text style={pad.label}>YOUR SECRET ROLE</Text>
        <Text style={pad.role}>{state.roleLabel}</Text>
        <Text style={styles.body}>{state.hint}</Text>
        {state.teammates.length > 0 ? (
          <Text style={styles.body}>
            Pack: {state.teammates.map((mate) => mate.name).join(", ")}
          </Text>
        ) : null}
        {state.notes.map((note) => (
          <Text key={note.targetId} style={styles.body}>
            {note.name}: {note.role}
          </Text>
        ))}
        <Text style={pad.label}>
          NIGHT {state.round} · {state.phase.toUpperCase()}
          {finished ? "" : ` · ${seconds}s`}
        </Text>
      </Card>
      {finished ? (
        <Card>
          <Text style={pad.resultTitle}>
            {state.winner === "wolves" ? "Wolves win" : "Village wins"} ·{" "}
            {won ? "your side" : "the other side"}
          </Text>
          {state.results?.ranking.map((entry) => (
            <Text key={entry.playerId} style={styles.body}>
              {entry.rank}. {entry.name} · {entry.score}
            </Text>
          ))}
        </Card>
      ) : null}
      {!finished && state.alive && state.actionKind && !state.hasActed ? (
        <Card>
          <Text style={pad.label}>
            {state.actionKind === "vote" ? "VOTE TO REMOVE" : "CHOOSE A TARGET"}
          </Text>
          {state.targets.map((target) => (
            <Btn
              key={target.id}
              small
              variant="secondary"
              label={target.name}
              onPress={() => void onAction(state.actionKind!, target.id)}
            />
          ))}
        </Card>
      ) : null}
      {!finished && state.hasActed ? (
        <Card><Text style={styles.body}>Choice locked. Wait for the next phase.</Text></Card>
      ) : null}
      {state.log.length > 0 ? (
        <Card>
          {state.log.map((entry) => (
            <Text key={`${entry.at}-${entry.text}`} style={styles.body}>
              {entry.text}
            </Text>
          ))}
        </Card>
      ) : null}
      <Text style={pad.label}>PLAYING AS {playerName.toUpperCase()}</Text>
    </View>
  );
}

const pad = StyleSheet.create({
  wrap: { gap: 14 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: theme.colors.textFaint, fontSize: 10, fontWeight: "700", letterSpacing: 1.1 },
  timer: { color: theme.colors.accent, fontSize: 22, fontWeight: "800" },
  name: { color: theme.colors.textMuted, fontSize: 13 },
  question: { color: theme.colors.text, fontSize: 24, fontWeight: "800", lineHeight: 30 },
  role: { color: theme.colors.text, fontSize: 26, fontWeight: "800" },
  resultTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "800" },
});

function TopBar({
  code,
  onLeave,
  phase,
}: {
  code: string;
  onLeave: () => void;
  phase: string;
}) {
  const dotColor =
    phase === "joined"
      ? theme.colors.mint
      : phase === "error" || phase === "closed"
        ? theme.colors.danger
        : theme.colors.amber;
  return (
    <View style={styles.topBar}>
      <Btn small variant="ghost" label="← Leave" onPress={onLeave} />
      <View style={styles.topBarCenter}>
        <Text style={styles.topLabel}>ROOM</Text>
        <Text style={styles.topCode}>{code}</Text>
      </View>
      <View style={[styles.connDot, { backgroundColor: dotColor }]} />
    </View>
  );
}

function HostControls({
  view,
  games,
  onSelect,
  onStart,
}: {
  view: { room: { gameId: string | null; players: Array<{ id: string; roles: string[] }> } };
  games: GameCatalogEntry[] | null;
  onSelect: (id: string, settings?: Record<string, unknown>) => Promise<boolean>;
  onStart: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [rounds, setRounds] = useState(8);
  const playerCount = view.room.players.filter((player) =>
    player.roles.includes("player"),
  ).length;
  const playable = (games ?? []).filter((game) => game.playable);
  const selected = playable.find((game) => game.id === view.room.gameId) ?? null;

  const start = async () => {
    setBusy(true);
    if (selected) {
      await onSelect(selected.id, { rounds, secondsPerQuestion: 20 });
    }
    await onStart();
    setBusy(false);
  };

  return (
    <Card>
      <SectionLabel>Host controls</SectionLabel>
      {!selected ? (
        <>
          <Text style={styles.gameTitle}>Choose a game</Text>
          {playable.map((game) => (
            <Btn
              key={game.id}
              label={`${game.name} · ${game.minPlayers}–${game.maxPlayers} players`}
              variant="secondary"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                await onSelect(game.id, { rounds, secondsPerQuestion: 20 });
                setBusy(false);
              }}
            />
          ))}
        </>
      ) : (
        <>
          <Text style={styles.gameTitle}>{selected.name}</Text>
          <Text style={styles.body}>
            {playerCount} {playerCount === 1 ? "player" : "players"} ready · needs{" "}
            {selected.minPlayers}
          </Text>
          <View style={styles.roundRow}>
            {[5, 8, 10].map((value) => (
              <Btn
                key={value}
                small
                variant={rounds === value ? "accent" : "secondary"}
                label={`${value} rounds`}
                onPress={() => setRounds(value)}
              />
            ))}
          </View>
          <Btn
            label={`Start ${selected.name}`}
            loading={busy}
            disabled={playerCount < selected.minPlayers}
            onPress={() => void start()}
          />
        </>
      )}
    </Card>
  );
}

function Controller({
  state,
  now,
  serverOffset,
  playerName,
  onAnswer,
}: {
  state: TriviaControllerState;
  now: number;
  serverOffset: number;
  playerName: string;
  onAnswer: (choice: number) => Promise<boolean>;
}) {
  const [pending, setPending] = useState<number | null>(null);
  const question = state.question;
  const revealed = state.phase !== "question";
  const remaining = Math.max(0, state.phaseEndsAt - (now + serverOffset));
  const ratio = Math.min(1, remaining / (state.secondsPerQuestion * 1000));
  const seconds = Math.ceil(remaining / 1000);

  useEffect(() => {
    if (state.hasAnswered || revealed) setPending(null);
  }, [state.hasAnswered, revealed]);

  if (!question) {
    return (
      <Card>
        <Text style={styles.body}>Waiting for the next question…</Text>
      </Card>
    );
  }

  return (
    <View style={styles.controller}>
      <View style={styles.controllerTop}>
        <View>
          <Text style={styles.topLabel}>PLAYING AS</Text>
          <Text style={styles.playerLabel}>{playerName}</Text>
        </View>
        <View style={styles.scoreRight}>
          <Text style={styles.scoreSmall}>{state.myScore.toLocaleString()}</Text>
          <Text style={styles.topLabel}>POINTS</Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          Question {state.round} of {state.totalRounds}
        </Text>
        <Text style={styles.meta}>
          {state.rank} of {state.totalPlayers}
        </Text>
        <Text style={styles.seconds}>{seconds}s</Text>
      </View>

      <View style={styles.timerTrack}>
        <View
          style={[
            styles.timerFill,
            { width: `${ratio * 100}%` },
            remaining <= 5000 ? styles.timerUrgent : null,
          ]}
        />
      </View>

      <Text style={styles.question}>{question.text}</Text>
      <Text style={styles.category}>{question.categoryLabel}</Text>

      <View style={styles.answers}>
        {question.choices.map((choice, index) => {
          const selected = state.myChoice === index;
          const correct = revealed && state.correctIndex === index;
          const wrong = revealed && selected && state.correctIndex !== index;
          return (
            <Btn
              key={`${question.index}-${index}`}
              variant="secondary"
              loading={pending === index}
              disabled={state.hasAnswered || revealed || pending !== null}
              label={choice}
              style={[
                styles.answer,
                selected ? styles.answerSelected : null,
                correct ? styles.answerCorrect : null,
                wrong ? styles.answerWrong : null,
              ]}
              onPress={() => {
                setPending(index);
                void onAnswer(index).then((ok) => {
                  if (!ok) setPending(null);
                });
              }}
            />
          );
        })}
      </View>

      {state.hasAnswered && !revealed ? (
        <Text style={styles.locked}>Answer locked. Watch the shared screen.</Text>
      ) : null}

      {revealed ? (
        <Card
          style={[
            styles.result,
            state.isCorrect ? styles.resultCorrect : styles.resultWrong,
          ]}
        >
          <Text style={styles.resultTitle}>
            {state.isCorrect ? "Correct" : "Not this time"}
            {state.pointsGained && state.pointsGained > 0
              ? `  +${state.pointsGained}`
              : ""}
          </Text>
          {state.explanation ? (
            <Text style={styles.body}>{state.explanation}</Text>
          ) : null}
        </Card>
      ) : null}

      {revealed ? (
        <Card>
          <SectionLabel>Standings</SectionLabel>
          <LeaderboardView
            entries={state.leaderboard.slice(0, 5)}
            highlightId={undefined}
          />
        </Card>
      ) : null}
    </View>
  );
}

function LeaderboardView({
  entries,
  highlightId,
}: {
  entries: Array<{ playerId: string; name: string; avatar: string; score: number }>;
  highlightId?: string;
}) {
  return (
    <View style={styles.board}>
      {entries.map((entry, index) => (
        <View
          key={entry.playerId}
          style={[
            styles.boardRow,
            entry.playerId === highlightId ? styles.boardRowYou : null,
          ]}
        >
          <Text style={styles.boardRank}>{index + 1}</Text>
          <Avatar id={entry.avatar} name={entry.name} size={28} />
          <Text style={styles.boardName} numberOfLines={1}>
            {entry.name}
          </Text>
          <Text style={styles.boardScore}>{entry.score.toLocaleString()}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  nameInput: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: theme.colors.lineStrong,
    borderRadius: theme.radius.md,
    color: theme.colors.text,
    fontSize: 18,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  topBarCenter: { alignItems: "center" },
  topLabel: { fontSize: 9, letterSpacing: 1.4, color: theme.colors.textFaint, fontWeight: "700" },
  topCode: { fontSize: 15, letterSpacing: 4, fontWeight: "700", color: theme.colors.text },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  title: { ...typography.title, color: theme.colors.text },
  body: { color: theme.colors.textMuted, fontSize: 13.5, lineHeight: 20 },
  codeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  codeLabel: { color: theme.colors.textFaint, fontSize: 11, letterSpacing: 1 },
  code: { color: theme.colors.text, fontSize: 22, fontWeight: "800", letterSpacing: 5 },
  players: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  playerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  offline: { opacity: 0.4 },
  playerName: { color: theme.colors.text, fontSize: 13 },
  hostStar: { color: theme.colors.amber, fontSize: 10 },
  gameHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  gameTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "700" },
  rule: { color: theme.colors.textMuted, fontSize: 12.5, lineHeight: 19 },
  waiting: { color: theme.colors.textFaint, fontSize: 13, textAlign: "center", paddingVertical: 8 },
  roundRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  controller: { gap: 12, paddingTop: 4 },
  controllerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  playerLabel: { color: theme.colors.text, fontSize: 17, fontWeight: "700" },
  scoreRight: { alignItems: "flex-end" },
  scoreSmall: { color: theme.colors.accent, fontSize: 24, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  meta: { color: theme.colors.textFaint, fontSize: 12 },
  seconds: { marginLeft: "auto", color: theme.colors.textMuted, fontSize: 13, fontWeight: "700" },
  timerTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.09)",
    overflow: "hidden",
  },
  timerFill: { height: 6, backgroundColor: theme.colors.accent, borderRadius: 3 },
  timerUrgent: { backgroundColor: theme.colors.danger },
  question: { ...typography.title, color: theme.colors.text, lineHeight: 30, marginTop: 4 },
  category: { color: theme.colors.textFaint, fontSize: 11, letterSpacing: 1, textTransform: "uppercase" },
  answers: { gap: 9, marginTop: 4 },
  answer: { minHeight: 58, alignItems: "flex-start", paddingVertical: 8 },
  answerSelected: { borderColor: "rgba(110,91,255,0.8)", backgroundColor: "rgba(110,91,255,0.18)" },
  answerCorrect: { borderColor: "rgba(61,220,151,0.7)", backgroundColor: "rgba(61,220,151,0.14)" },
  answerWrong: { borderColor: "rgba(255,92,122,0.6)", backgroundColor: "rgba(255,92,122,0.1)" },
  locked: { color: theme.colors.textMuted, fontSize: 13, textAlign: "center" },
  result: { borderWidth: 1 },
  resultCorrect: {
    borderColor: "rgba(61,220,151,0.4)",
    backgroundColor: "rgba(61,220,151,0.08)",
  },
  resultWrong: {
    borderColor: "rgba(255,92,122,0.35)",
    backgroundColor: "rgba(255,92,122,0.06)",
  },
  resultTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  score: { color: theme.colors.accent, fontSize: 40, fontWeight: "800" },
  scoreUnit: { fontSize: 14, fontWeight: "500", color: theme.colors.textMuted },
  board: { gap: 6 },
  boardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderRadius: theme.radius.sm,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  boardRowYou: { backgroundColor: "rgba(110,91,255,0.14)" },
  boardRank: { width: 16, color: theme.colors.textFaint, fontSize: 12, fontWeight: "700" },
  boardName: { flex: 1, color: theme.colors.text, fontSize: 14 },
  boardScore: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
});
