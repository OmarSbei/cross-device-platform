import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Btn, BrandRow, Card, Pill, Screen, SectionLabel } from "../components/ui";
import { getName } from "../lib/storage";
import type { RootStackParamList } from "../navigation";
import { theme, typography } from "../theme";

export function HomeScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [name, setName] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getName().then((value) => {
        if (active) setName(value);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const greeting = name.trim().length > 0 ? `Hey, ${name.trim()}` : "Ready to play?";

  return (
    <Screen scroll>
      <View style={styles.header}>
        <BrandRow />
        <Pill label="Guest play" />
      </View>

      <View style={styles.hero}>
        <Text style={styles.greeting}>{greeting}</Text>
        <Text style={styles.heroTitle}>Your phone is the controller.</Text>
        <Text style={styles.heroBody}>
          Join a room on any screen, or start one here and invite the people next
          to you.
        </Text>
      </View>

      <Cmd
        title="Create a room"
        body="Play with friends on their phones. The shared screen is optional."
        onPress={() => navigation.navigate("Room", { mode: "create" })}
      />
      <View style={styles.row}>
        <View style={styles.rowItem}>
          <Cmd
            compact
            title="Join a room"
            body="Enter a six character code."
            onPress={() => navigation.navigate("Join")}
          />
        </View>
        <View style={styles.rowItem}>
          <Cmd
            compact
            title="Scan a QR"
            body="Point at the screen."
            onPress={() => navigation.navigate("Scan")}
          />
        </View>
      </View>
      <Cmd
        title="Play solo"
        body="Trivia against the clock. Works without a room."
        accent
        onPress={() => navigation.navigate("Solo")}
      />

      <Card style={styles.howCard}>
        <SectionLabel>How it works</SectionLabel>
        <Step number="1" text="Open a game screen on a TV or laptop, or create a room on this phone." />
        <Step number="2" text="Everyone joins with the code or QR. Your phone becomes the controller." />
        <Step number="3" text="The server keeps the scores. Answers stay private until the reveal." />
      </Card>
    </Screen>
  );
}

function Cmd({
  title,
  body,
  onPress,
  accent = false,
  compact = false,
}: {
  title: string;
  body: string;
  onPress: () => void;
  accent?: boolean;
  compact?: boolean;
}) {
  return (
    <Card style={accent ? styles.cmdAccent : undefined}>
      <Text style={styles.cmdTitle}>{title}</Text>
      <Text style={styles.cmdBody}>{body}</Text>
      <Btn
        small={compact}
        variant={accent ? "accent" : "secondary"}
        label={accent ? "Start solo" : "Open"}
        onPress={onPress}
      />
    </Card>
  );
}

function Step({ number, text }: { number: string; text: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNumber}>
        <Text style={styles.stepNumberText}>{number}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hero: { gap: 8, paddingVertical: 12 },
  greeting: { ...typography.label, color: theme.colors.accent },
  heroTitle: {
    ...typography.display,
    color: theme.colors.text,
    lineHeight: 40,
  },
  heroBody: { color: theme.colors.textMuted, ...typography.body },
  row: { flexDirection: "row", gap: 12 },
  rowItem: { flex: 1 },
  cmdTitle: { fontSize: 19, fontWeight: "700", color: theme.colors.text },
  cmdBody: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19 },
  cmdAccent: {
    borderColor: "rgba(201,249,91,0.3)",
    backgroundColor: "rgba(201,249,91,0.05)",
  },
  howCard: { marginTop: 6 },
  step: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumberText: { fontSize: 11, fontWeight: "700", color: theme.colors.accent },
  stepText: { flex: 1, color: theme.colors.textMuted, fontSize: 13.5, lineHeight: 20 },
});
