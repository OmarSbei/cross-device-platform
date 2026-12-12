import { FlatList, Image, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { GameCatalogEntry } from "@tessera/contracts";
import { Btn, Card, ErrorNote, Loading, Pill, Screen, SectionLabel } from "../components/ui";
import { useCatalog } from "../lib/useCatalog";
import { WEB_URL } from "../lib/config";
import type { RootStackParamList } from "../navigation";
import { theme, typography } from "../theme";

export function GamesScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { games, error, reload } = useCatalog();

  return (
    <Screen>
      <FlatList
        data={games ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <SectionLabel>Game library</SectionLabel>
            <Text style={styles.title}>Play together or solo</Text>
            <Text style={styles.body}>
              Trivia, Quick Guess and Wolves at Dusk are live. Announced games
              stay marked as coming soon until they are playable.
            </Text>
            {error ? <ErrorNote message={error} /> : null}
            {error ? <Btn small variant="secondary" label="Try again" onPress={reload} /> : null}
            {!games && !error ? <Loading /> : null}
          </View>
        }
        renderItem={({ item }) => (
          <GameRow
            game={item}
            onHost={() =>
              navigation.navigate("Room", { mode: "create", gameId: item.id })
            }
            onSolo={() => navigation.navigate("Solo")}
          />
        )}
        ListEmptyComponent={
          !error ? <Text style={styles.empty}>No games loaded yet.</Text> : null
        }
      />
    </Screen>
  );
}

function GameRow({
  game,
  onHost,
  onSolo,
}: {
  game: GameCatalogEntry;
  onHost: () => void;
  onSolo: () => void;
}) {
  return (
    <Card style={[styles.card, game.playable ? null : styles.soonCard]}>
      {game.image ? (
        <Image
          source={{ uri: `${WEB_URL}${game.image}` }}
          style={styles.cover}
          resizeMode="cover"
          accessibilityLabel={`${game.name} cover`}
        />
      ) : null}
      <View style={[styles.accent, { backgroundColor: game.accent }]} />
      <View style={styles.rowHead}>
        <Pill
          label={game.playable ? "Playable now" : "Coming soon"}
          tone={game.playable ? "success" : "neutral"}
        />
        <Text style={styles.minutes}>{game.estimatedMinutes} min</Text>
      </View>
      <Text style={styles.cardTitle}>{game.name}</Text>
      <Text style={styles.tagline}>{game.tagline}</Text>
      <Text style={styles.desc}>{game.description}</Text>
      <Text style={styles.meta}>
        {game.minPlayers}–{game.maxPlayers} players
      </Text>
      {game.playable ? (
        <View style={styles.actions}>
          <Btn small label="Host a room" onPress={onHost} style={styles.action} />
          {game.id === "trivia-battle" ? (
            <Btn
              small
              variant="secondary"
              label="Play solo"
              onPress={onSolo}
              style={styles.action}
            />
          ) : null}
        </View>
      ) : (
        <Text style={styles.soonText}>Not available yet</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 40, gap: 14 },
  header: { gap: 8, marginBottom: 6 },
  title: { ...typography.title, color: theme.colors.text },
  body: { color: theme.colors.textMuted, ...typography.body },
  empty: { color: theme.colors.textFaint, textAlign: "center", padding: 30 },
  cover: { width: "100%", height: 140, borderRadius: 12, marginBottom: 8 },
  card: { overflow: "hidden", paddingLeft: 24 },
  soonCard: { opacity: 0.75 },
  accent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    borderRadius: 2,
  },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  minutes: { color: theme.colors.textFaint, fontSize: 11 },
  cardTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  tagline: { color: theme.colors.accent, fontSize: 13, fontWeight: "600" },
  desc: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19 },
  meta: { color: theme.colors.textFaint, fontSize: 12 },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  action: { flex: 1 },
  soonText: { color: theme.colors.textFaint, fontSize: 12 },
});
