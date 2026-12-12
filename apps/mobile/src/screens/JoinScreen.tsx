import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Btn, Card, ErrorNote, Screen, SectionLabel } from "../components/ui";
import { getName, saveName } from "../lib/storage";
import type { RootStackParamList } from "../navigation";
import { theme } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Join">;

export function JoinScreen({ navigation }: Props) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getName().then((saved) => setName(saved));
  }, []);

  const join = async () => {
    const normalized = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (normalized.length !== 6) {
      setError("Room codes have 6 characters.");
      return;
    }
    if (name.trim().length === 0) {
      setError("Enter a name so the room can show you.");
      return;
    }
    await saveName(name);
    navigation.replace("Room", { mode: "join", code: normalized });
  };

  return (
    <Screen scroll>
      <Card>
        <SectionLabel>Room code</SectionLabel>
        <TextInput
          style={styles.codeInput}
          value={code}
          onChangeText={(value) =>
            setCode(value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6))
          }
          placeholder="7KQ4PD"
          placeholderTextColor={theme.colors.textFaint}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          accessibilityLabel="Room code"
        />
        <Text style={styles.hint}>The code is on the shared screen.</Text>
      </Card>

      <Card>
        <SectionLabel>Your name</SectionLabel>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={(value) => setName(value.slice(0, 20))}
          placeholder="Alex"
          placeholderTextColor={theme.colors.textFaint}
          autoCapitalize="words"
          maxLength={20}
          accessibilityLabel="Your name"
        />
        <Text style={styles.hint}>Players see this name on the big screen.</Text>
      </Card>

      {error ? <ErrorNote message={error} /> : null}

      <Btn label="Join room" onPress={() => void join()} />
      <Btn
        variant="secondary"
        label="Scan a QR code instead"
        onPress={() => navigation.navigate("Scan")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeInput: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: theme.colors.lineStrong,
    borderRadius: theme.radius.md,
    color: theme.colors.text,
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: 10,
    textAlign: "center",
    paddingVertical: 16,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: theme.colors.lineStrong,
    borderRadius: theme.radius.md,
    color: theme.colors.text,
    fontSize: 17,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 6,
  },
  hint: { color: theme.colors.textFaint, fontSize: 12, marginTop: 6 },
});
