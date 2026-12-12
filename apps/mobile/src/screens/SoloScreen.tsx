import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { GameContext } from "@tessera/game-engine";
import {
  triviaGame,
  type TriviaState,
} from "@tessera/game-trivia";
import { Btn, Card, Pill, Screen, SectionLabel } from "../components/ui";
import { getName, recordResult, type PlayerStats } from "../lib/storage";
import { theme, typography } from "../theme";

const PLAYER_ID = "solo-player";
const ROUNDS = 8;
const SECONDS = 20;

function makeContext(name: string, now: number): GameContext {
  return {
    roomCode: "SOLO",
    players: [{ id: PLAYER_ID, name, avatar: "prism" }],
    settings: { rounds: ROUNDS, secondsPerQuestion: SECONDS },
    now,
    random: Math.random,
  };
}

function createSolo(name: string): TriviaState {
  return triviaGame.createInitialState(makeContext(name, Date.now()));
}

export function SoloScreen() {
  const [name, setName] = useState<string>("Player");
  const [state, setState] = useState<TriviaState | null>(null);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const recorded = useRef(false);
  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    let active = true;
    void getName().then((stored) => {
      if (!active) return;
      const value = stored.trim() || "Player";
      setName(value);
      setState(createSolo(value));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      setState((previous) => {
        if (!previous) return previous;
        if (previous.phase === "finished") return previous;
        return triviaGame.tick!(previous, makeContext(nameRef.current, current)).state;
      });
    }, 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (state?.phase !== "finished" || recorded.current) return;
    recorded.current = true;
    void recordResult(state.scores[PLAYER_ID] ?? 0).then(setStats);
  }, [state?.phase, state?.scores]);

  const answer = (choiceIndex: number) => {
    setState((current) => {
      if (!current) return current;
      const context = makeContext(nameRef.current, Date.now());
      const validation = triviaGame.validateAction(
        current,
        { type: "answer", playerId: PLAYER_ID, round: current.round, choiceIndex },
        context,
      );
      if (!validation.ok) {
        setError(validation.error ?? "That answer is not allowed");
        return current;
      }
      setError(null);
      return triviaGame.handleAction(
        current,
        { type: "answer", playerId: PLAYER_ID, round: current.round, choiceIndex },
        context,
      ).state;
    });
  };

  const restart = () => {
    recorded.current = false;
    setError(null);
    setStats(null);
    setState(createSolo(nameRef.current));
  };

  if (!state) {
    return (
      <Screen style={styles.center}>
        <Text style={styles.body}>Preparing your questions…</Text>
      </Screen>
    );
  }

  const question = state.questions[state.round - 1];
  const revealed = state.phase !== "question";
  const answerRecord = state.answers[PLAYER_ID];
  const remaining = Math.max(0, state.roundEndsAt - now);
  const ratio = Math.min(1, remaining / (SECONDS * 1000));

  if (state.phase === "finished") {
    const results = triviaGame.getResults(state, makeContext(name, now));
    const score = state.scores[PLAYER_ID] ?? 0;
    return (
      <Screen scroll>
        <Pill label="Solo complete" tone="accent" />
        <Text style={styles.title}>
          {score.toLocaleString()} points
        </Text>
        <Text style={styles.body}>
          {results.ranking[0] ? `${results.ranking[0].name}, that was your final score.` : ""}
        </Text>
        <Card>
          <SectionLabel>This device</SectionLabel>
          <View style={styles.statsRow}>
            <Stat label="Games" value={String(stats?.gamesPlayed ?? 1)} />
            <Stat label="Best" value={(stats?.bestScore ?? score).toLocaleString()} />
            <Stat
              label="Total"
              value={(stats?.totalPoints ?? score).toLocaleString()}
            />
          </View>
        </Card>
        <Btn label="Play again" onPress={restart} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          Question {state.round} of {state.totalRounds}
        </Text>
        <Text style={styles.meta}>{state.scores[PLAYER_ID] ?? 0} pts</Text>
        <Text style={styles.seconds}>{Math.ceil(remaining / 1000)}s</Text>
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

      {question ? (
        <>
          <Text style={styles.question}>{question.text}</Text>
          <Text style={styles.category}>
            {question.category} · {question.difficulty}
          </Text>
        </>
      ) : null}

      <View style={styles.answers}>
        {question?.choices.map((choice, index) => {
          const selected = answerRecord?.choiceIndex === index;
          const correct = revealed && question.correctIndex === index;
          const wrong = revealed && selected && question.correctIndex !== index;
          return (
            <Btn
              key={choice}
              variant="secondary"
              disabled={Boolean(answerRecord) || revealed}
              label={choice}
              style={[
                styles.answer,
                selected ? styles.answerSelected : null,
                correct ? styles.answerCorrect : null,
                wrong ? styles.answerWrong : null,
              ]}
              onPress={() => answer(index)}
            />
          );
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {answerRecord && !revealed ? (
        <Text style={styles.locked}>Locked in. Wait for the reveal…</Text>
      ) : null}

      {revealed && question ? (
        <Card
          style={[
            styles.result,
            answerRecord?.correct ? styles.resultCorrect : styles.resultWrong,
          ]}
        >
          <Text style={styles.resultTitle}>
            {answerRecord?.correct ? "Correct" : "Not this time"}
            {answerRecord && answerRecord.points > 0 ? `  +${answerRecord.points}` : ""}
          </Text>
          <Text style={styles.body}>{question.explanation}</Text>
        </Card>
      ) : null}

      <Text style={styles.footer}>Solo runs on this device. No room needed.</Text>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  title: { ...typography.title, color: theme.colors.text },
  body: { color: theme.colors.textMuted, fontSize: 13.5, lineHeight: 20 },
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
  question: { ...typography.title, color: theme.colors.text, lineHeight: 30 },
  category: { color: theme.colors.textFaint, fontSize: 11, letterSpacing: 1, textTransform: "uppercase" },
  answers: { gap: 9 },
  answer: { minHeight: 58, alignItems: "flex-start" },
  answerSelected: { borderColor: "rgba(110,91,255,0.8)", backgroundColor: "rgba(110,91,255,0.18)" },
  answerCorrect: { borderColor: "rgba(61,220,151,0.7)", backgroundColor: "rgba(61,220,151,0.14)" },
  answerWrong: { borderColor: "rgba(255,92,122,0.6)", backgroundColor: "rgba(255,92,122,0.1)" },
  locked: { color: theme.colors.textMuted, fontSize: 13, textAlign: "center" },
  error: { color: theme.colors.danger, fontSize: 13 },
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
  statsRow: { flexDirection: "row", gap: 10 },
  stat: { flex: 1 },
  statValue: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  statLabel: { color: theme.colors.textFaint, fontSize: 11 },
  footer: { color: theme.colors.textFaint, fontSize: 11.5, textAlign: "center" },
});
