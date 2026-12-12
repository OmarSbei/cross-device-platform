import { useCallback, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Avatar, Btn, Card, Pill, Screen, SectionLabel } from "../components/ui";
import { getName, getStats, saveName, type PlayerStats } from "../lib/storage";
import { SERVER_URL } from "../lib/config";
import { theme, typography } from "../theme";

export function ProfileScreen() {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [stats, setStats] = useState<PlayerStats>({
    gamesPlayed: 0,
    bestScore: 0,
    totalPoints: 0,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([getName(), getStats()]).then(([storedName, storedStats]) => {
        if (!active) return;
        setName(storedName);
        setStats(storedStats);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const save = async () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    await saveName(trimmed);
    setEditing(false);
    setSaved(true);
  };

  return (
    <Screen scroll>
      <SectionLabel>Profile</SectionLabel>
      <View style={styles.identity}>
        <Avatar id="prism" name={name || "G"} size={64} />
        <View style={styles.identityText}>
          {editing ? (
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(value) => {
                setName(value.slice(0, 20));
                setSaved(false);
              }}
              maxLength={20}
              autoFocus
              placeholder="Your name"
              placeholderTextColor={theme.colors.textFaint}
            />
          ) : (
            <Text style={styles.name}>{name.trim() || "Guest player"}</Text>
          )}
          <Pill label="Guest" />
        </View>
      </View>

      {editing ? (
        <View style={styles.editActions}>
          <Btn small label="Save name" onPress={() => void save()} />
          <Btn small variant="ghost" label="Cancel" onPress={() => setEditing(false)} />
        </View>
      ) : (
        <Btn
          small
          variant="secondary"
          label={saved ? "Saved" : "Edit name"}
          onPress={() => {
            setEditing(true);
            setSaved(false);
          }}
        />
      )}

      <Card>
        <SectionLabel>Your stats on this device</SectionLabel>
        <View style={styles.statsRow}>
          <Stat value={String(stats.gamesPlayed)} label="Games played" />
          <Stat value={stats.bestScore.toLocaleString()} label="Best score" />
          <Stat value={stats.totalPoints.toLocaleString()} label="Total points" />
        </View>
        <Text style={styles.note}>
          Solo games and finished room games are recorded on this phone. Accounts
          and cloud history are not built yet.
        </Text>
      </Card>

      <Card>
        <SectionLabel>Connection</SectionLabel>
        <Text style={styles.serverUrl}>{SERVER_URL}</Text>
        <Text style={styles.note}>
          Set EXPO_PUBLIC_SERVER_URL to use another backend. Phones on the same
          Wi-Fi use the laptop address automatically.
        </Text>
      </Card>

      <Card>
        <SectionLabel>Preferences</SectionLabel>
        <Text style={styles.note}>
          Sound, haptics and reduced motion controls arrive with the next polish
          milestone. Guest play needs no account.
        </Text>
      </Card>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: "row", alignItems: "center", gap: 16 },
  identityText: { flex: 1, gap: 6 },
  name: { ...typography.title, color: theme.colors.text },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.lineStrong,
    borderRadius: theme.radius.sm,
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "700",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  editActions: { flexDirection: "row", gap: 10 },
  statsRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  stat: { flex: 1, gap: 4 },
  statValue: { color: theme.colors.text, fontSize: 22, fontWeight: "700" },
  statLabel: { color: theme.colors.textFaint, fontSize: 11 },
  note: { color: theme.colors.textMuted, fontSize: 12.5, lineHeight: 19 },
  serverUrl: { color: theme.colors.accent, fontSize: 13 },
});
