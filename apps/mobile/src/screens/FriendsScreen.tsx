import { StyleSheet, Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Btn, Card, Pill, Screen, SectionLabel } from "../components/ui";
import type { RootStackParamList } from "../navigation";
import { theme, typography } from "../theme";

/**
 * Social features are intentionally not implemented yet. This screen explains
 * what exists today and what comes next instead of showing invented friends.
 */
export function FriendsScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <Screen scroll>
      <SectionLabel>Friends</SectionLabel>
      <Text style={styles.title}>Play with the people around you</Text>
      <Text style={styles.body}>
        Friends, invites, chat and notifications are available on the web app.
        Sign in there to add friends and invite them to play.
      </Text>

      <Card>
        <Pill label="Available now" tone="success" />
        <Text style={styles.cardTitle}>Share a room code</Text>
        <Text style={styles.cardBody}>
          Create a room, then read the six character code aloud. Anyone can join
          as a guest without an account.
        </Text>
        <Btn label="Create a room" onPress={() => navigation.navigate("Room", { mode: "create" })} />
      </Card>

      <Card>
        <Pill label="Coming next" tone="neutral" />
        <Text style={styles.cardTitle}>Open the web app</Text>
        <Text style={styles.cardBody}>
          Create an account on the website to use friends, chat and in-app
          notifications. Room codes still work for guest play on this phone.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: theme.colors.text },
  body: { color: theme.colors.textMuted, ...typography.body, marginBottom: 6 },
  cardTitle: { color: theme.colors.text, fontSize: 17, fontWeight: "700" },
  cardBody: { color: theme.colors.textMuted, fontSize: 13.5, lineHeight: 20 },
});
