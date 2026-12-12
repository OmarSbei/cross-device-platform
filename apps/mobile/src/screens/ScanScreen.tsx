import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Btn, Screen } from "../components/ui";
import type { RootStackParamList } from "../navigation";
import { theme } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Scan">;

function extractCode(data: string): string | null {
  const trimmed = data.trim();
  const joinMatch = trimmed.match(/\/join\/([A-Za-z0-9]{6})/);
  if (joinMatch?.[1]) return joinMatch[1].toUpperCase();
  const plain = trimmed.toUpperCase();
  if (/^[A-Z0-9]{6}$/.test(plain)) return plain;
  const loose = plain.match(/\b([A-Z0-9]{6})\b/);
  return loose?.[1] ?? null;
}

export function ScanScreen({ navigation }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!permission) {
    return (
      <Screen style={styles.center}>
        <Text style={styles.text}>Checking camera permission…</Text>
      </Screen>
    );
  }

  if (!permission.granted) {
    return (
      <Screen style={styles.center}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.text}>
          Tessera uses the camera only to read the room QR code on the shared
          screen.
        </Text>
        <Btn label="Allow camera" onPress={() => void requestPermission()} />
      </Screen>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={
          scanned
            ? undefined
            : (result) => {
                const code = extractCode(result.data);
                if (!code) {
                  setMessage("That QR code is not a Tessera room code.");
                  return;
                }
                setScanned(true);
                navigation.replace("Room", { mode: "join", code });
              }
        }
      />
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={styles.hint}>Point at the QR code on the game screen</Text>
        {message ? <Text style={styles.warning}>{message}</Text> : null}
      </View>
      <View style={styles.bottom}>
        <Btn
          variant="secondary"
          label="Enter the code by hand"
          onPress={() => navigation.navigate("Join")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
    gap: 14,
  },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  text: { color: theme.colors.textMuted, textAlign: "center", fontSize: 14, lineHeight: 20 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  frame: {
    width: 240,
    height: 240,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: theme.colors.accent,
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  hint: { color: "#fff", fontSize: 14, fontWeight: "600", textAlign: "center" },
  warning: { color: theme.colors.amber, fontSize: 13, paddingHorizontal: 24, textAlign: "center" },
  bottom: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 40,
  },
});
