import type { ReactNode } from "react";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { avatarColor, theme, typography } from "../theme";

export function Screen({
  children,
  scroll = false,
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, style]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      {content}
      <AppCredit />
    </SafeAreaView>
  );
}

function AppCredit() {
  return (
    <View style={styles.credit}>
      <Text style={styles.creditText}>
        © {new Date().getFullYear()} Tessera. All Rights Reserved.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          void Linking.openURL("https://www.instagram.com/sbei_studio_");
        }}
      >
        <Text style={styles.creditLink}>Designed And Developed By SBEI Studio</Text>
      </Pressable>
    </View>
  );
}

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost";

export function Btn({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  small = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        small ? styles.btnSmall : null,
        variant === "primary" ? styles.btnPrimary : null,
        variant === "accent" ? styles.btnAccent : null,
        variant === "secondary" ? styles.btnSecondary : null,
        variant === "ghost" ? styles.btnGhost : null,
        pressed ? styles.btnPressed : null,
        disabled ? styles.btnDisabled : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "accent" ? theme.colors.accentInk : theme.colors.text}
        />
      ) : (
        <Text
          style={[
            styles.btnLabel,
            variant === "accent" ? styles.btnLabelAccent : null,
            variant === "ghost" ? styles.btnLabelGhost : null,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Pill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
}) {
  return (
    <View style={[styles.pill, pillTones[tone]]}>
      <Text style={[styles.pillLabel, pillLabelTones[tone]]}>{label}</Text>
    </View>
  );
}

import { Image } from "react-native";

export function Avatar({
  id,
  name,
  size = 36,
}: {
  id: string;
  name: string;
  size?: number;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const [failed, setFailed] = useState(false);
  const src = `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(id)}&size=${size}`;
  if (failed) {
    return (
      <View
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: avatarColor(id),
          },
        ]}
      >
        <Text style={[styles.avatarText, { fontSize: size * 0.42 }]}>{initial}</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: src }}
      onError={() => setFailed(true)}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

export function BrandMark({ size = 26 }: { size?: number }) {
  const tile = size * 0.32;
  return (
    <View style={{ width: size, height: size, flexDirection: "row", flexWrap: "wrap", gap: size * 0.06 }}>
      <View style={[styles.tile, { width: tile, height: tile, backgroundColor: "#6e5bff" }]} />
      <View style={[styles.tile, { width: tile, height: tile, backgroundColor: "#c9f95b" }]} />
      <View style={[styles.tile, { width: tile, height: tile, backgroundColor: "#57c6ff" }]} />
      <View style={[styles.tile, { width: tile, height: tile, backgroundColor: "#ff7a5c" }]} />
    </View>
  );
}

export function BrandRow() {
  return (
    <View style={styles.brandRow}>
      <BrandMark />
      <Text style={styles.brandName}>{theme.brand.name}</Text>
    </View>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <View style={styles.errorNote}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.colors.accent} />
      {label ? <Text style={styles.loadingText}>{label}</Text> : null}
    </View>
  );
}

const pillTones = StyleSheet.create({
  neutral: { backgroundColor: "rgba(255,255,255,0.06)" },
  accent: { backgroundColor: "rgba(201,249,91,0.12)" },
  success: { backgroundColor: "rgba(61,220,151,0.12)" },
  warning: { backgroundColor: "rgba(255,200,87,0.14)" },
  danger: { backgroundColor: "rgba(255,92,122,0.14)" },
});

const pillLabelTones = StyleSheet.create({
  neutral: { color: theme.colors.textMuted },
  accent: { color: theme.colors.accent },
  success: { color: theme.colors.mint },
  warning: { color: theme.colors.amber },
  danger: { color: theme.colors.danger },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.ink },
  fill: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 96, gap: 16 },
  btn: {
    minHeight: 50,
    borderRadius: theme.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  btnSmall: { minHeight: 38, paddingHorizontal: 14 },
  btnPrimary: { backgroundColor: theme.colors.primary },
  btnAccent: { backgroundColor: theme.colors.accent },
  btnSecondary: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  btnGhost: { backgroundColor: "transparent" },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.45 },
  btnLabel: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  btnLabelAccent: { color: theme.colors.accentInk },
  btnLabelGhost: { color: theme.colors.textMuted, fontSize: 14 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.line,
    padding: 20,
    gap: 10,
  },
  pill: {
    alignSelf: "flex-start",
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  avatar: { alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: "#08101a" },
  sectionLabel: {
    ...typography.label,
    color: theme.colors.textFaint,
  },
  tile: { borderRadius: 3 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandName: { fontSize: 20, fontWeight: "800", color: theme.colors.text, letterSpacing: -0.4 },
  errorNote: {
    backgroundColor: "rgba(255,92,122,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,92,122,0.3)",
    borderRadius: theme.radius.md,
    padding: 12,
  },
  errorText: { color: "#ff9aac", fontSize: 13, lineHeight: 19 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: theme.colors.textMuted, fontSize: 14 },
  credit: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    alignItems: "center",
    gap: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.line,
  },
  creditText: { color: theme.colors.textFaint, fontSize: 10 },
  creditLink: { color: theme.colors.accent, fontSize: 10, fontWeight: "600" },
});
