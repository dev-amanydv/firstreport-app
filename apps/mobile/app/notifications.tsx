import type { Words } from "../src/lib/i18n";
import { Fragment, useState, type ComponentProps, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { BREAKING_DAILY_MAX, BREAKING_MAX_AGE_MINUTES, BREAKING_MIN_OUTLETS, QUIZ_QUESTIONS } from "@fr/shared";
import { BackIcon, BellIcon, BoltIcon, BookmarkIcon, FlameIcon, QuizIcon } from "../src/components/icons";
import { NotifyPreview } from "../src/components/NotifyPreview";
import type { NotifyPrefs } from "../src/lib/notifications";
import { requestPermission, setPref, useNotifications } from "../src/notifications";
import { fonts, metrics, type Palette, sans } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";
import { t } from "../src/lib/i18n";
import { Text } from "../src/components/Text";

type Kind = keyof NotifyPrefs;
type IconComponent = (props: { color: string; size?: number }) => ReactNode;

const KINDS: { key: Kind; icon: IconComponent; title: Words; promise: Words; preview: Omit<ComponentProps<typeof NotifyPreview>, "palette"> }[] = [
  {
    key: "breaking",
    icon: BoltIcon,
    title: "Breaking news",
    promise: "Up to {n} a day · never 10 pm–7 am",
    preview: {
      kicker: { breaking: true, when: "now" },
      title: "Kesarganj bridge collapses during evening rush",
      body: "A 40-year-old road bridge over the Gandak gave way at 7:10 pm.",
    },
  },
  {
    key: "quiz",
    icon: QuizIcon,
    title: "Daily quiz",
    promise: "7 am, when it's ready",
    preview: { kicker: { breaking: false, line: "FirstReport · 7:00" }, title: "Today's quiz is ready", body: `${QUIZ_QUESTIONS} questions on the stories every outlet covered.` },
  },
  {
    key: "streak",
    icon: FlameIcon,
    title: "Streak reminder",
    promise: "8:30 pm, only if you haven't read yet",
    preview: { kicker: { breaking: false, line: "FirstReport · 8:30 pm" }, title: "Keep your 6-day streak", body: "Read 5 stories before midnight to make it 7." },
  },
];

// Account → Notifications: whether the phone lets us reach the reader, and a switch per kind with a preview of
// what it looks like. While the phone blocks us, the switches keep their positions but are dimmed.
export default function NotificationsScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { permission, prefs } = useNotifications();
  const [open, setOpen] = useState<Kind | null>("breaking");
  const allowed = permission === "granted";

  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: palette.canvas }]}>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t("Back")}
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && { opacity: 0.5 }]}
      >
        <BackIcon color={palette.ink} />
      </Pressable>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t("Notifications")}
        </Text>

        <Status palette={palette} />

        <Text style={[styles.sectionLabel, { color: palette.muted }]} accessibilityRole="header">
          {t("SEND ME")}
        </Text>
        <View style={[styles.group, { backgroundColor: palette.card }]}>
          {KINDS.map((kind, i) => (
            <Fragment key={kind.key}>
              {i > 0 ? <View style={[styles.divider, { backgroundColor: palette.hairline }]} /> : null}
              <Pressable
                onPress={() => setOpen(open === kind.key ? null : kind.key)}
                accessibilityRole="button"
                accessibilityHint={open === kind.key ? t("Hides the preview") : t("Shows what it looks like")}
                style={styles.row}
              >
                <View style={[styles.icon, { backgroundColor: kind.key === "breaking" ? accentWash(palette) : palette.segment }, !allowed && styles.dim]}>
                  <kind.icon color={kind.key === "breaking" ? palette.accent : palette.ink} size={18} />
                </View>
                <View style={[styles.rowText, !allowed && styles.dim]}>
                  <Text style={[styles.rowTitle, { color: palette.ink }]}>{t(kind.title)}</Text>
                  <Text style={[styles.rowPromise, { color: palette.muted }]}>{t(kind.promise, { n: BREAKING_DAILY_MAX })}</Text>
                </View>
                <Switch
                  value={prefs[kind.key]}
                  onValueChange={(value) => setPref(kind.key, value)}
                  disabled={!allowed}
                  accessibilityLabel={t(kind.title)}
                  trackColor={{ false: palette.hairline, true: palette.ink }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={palette.hairline}
                />
              </Pressable>
              {open === kind.key ? (
                <View style={styles.preview}>
                  <NotifyPreview palette={palette} {...kind.preview} />
                </View>
              ) : null}
            </Fragment>
          ))}
          <View style={[styles.divider, { backgroundColor: palette.hairline }]} />
          <View style={styles.row} accessible accessibilityLabel={t("{label}, coming soon", { label: t("Followed stories") })}>
            <View style={[styles.icon, styles.dim, { backgroundColor: palette.segment }]}>
              <BookmarkIcon color={palette.ink} size={17} />
            </View>
            <View style={[styles.rowText, styles.dim]}>
              <Text style={[styles.rowTitle, { color: palette.ink }]}>{t("Followed stories")}</Text>
              <Text style={[styles.rowPromise, { color: palette.muted }]}>{t("New developments in stories you follow")}</Text>
            </View>
            <View style={[styles.soon, { backgroundColor: palette.hairline }]}>
              <Text style={[styles.soonText, { color: palette.muted }]}>{t("Soon")}</Text>
            </View>
          </View>
        </View>
        <Text style={[styles.fine, { color: palette.muted }]}>
          {permission === "blocked"
            ? t("Your choices are kept, and apply again as soon as notifications are allowed.")
            : t("Breaking alerts go out when {n} or more outlets report the same thing within {h} hours. Tap a row to see what it looks like.", { n: BREAKING_MIN_OUTLETS, h: BREAKING_MAX_AGE_MINUTES / 60 })}
        </Text>
      </ScrollView>
    </View>
  );
}

const accentWash = (palette: Palette) => `${palette.accent}21`;

function Status({ palette }: { palette: Palette }) {
  const { permission, prefs } = useNotifications();
  if (permission === "unknown") return <View style={[styles.status, { backgroundColor: palette.card, minHeight: 88 }]} />;
  const anyOn = prefs.breaking || prefs.quiz || prefs.streak;
  const on = permission === "granted" && anyOn;
  const [title, body] =
    permission === "blocked"
      ? [t("Blocked in phone settings"), t("Your phone isn't letting FirstReport send notifications.")]
      : permission === "undetermined"
        ? [t("Notifications are off"), t("Turn them on for breaking news and your daily quiz.")]
        : anyOn
          ? [t("Notifications are on"), t("We'll only send what you pick below.")]
          : [t("Everything is off"), t("Pick what you'd like below.")];

  return (
    <View style={[styles.status, { backgroundColor: palette.card }]} accessible={permission === "granted"} accessibilityLabel={`${title}. ${body}`}>
      <View style={styles.statusTop}>
        <View style={[styles.bell, { backgroundColor: on ? accentWash(palette) : palette.segment }]}>
          <BellIcon color={on ? palette.accent : palette.muted} size={26} />
          {on ? <View style={[styles.onDot, { backgroundColor: palette.accent, borderColor: palette.card }]} /> : null}
        </View>
        <View style={styles.statusText}>
          <Text style={[styles.statusTitle, { color: palette.ink }]}>{title}</Text>
          <Text style={[styles.statusBody, { color: palette.muted }]}>{body}</Text>
        </View>
      </View>
      {permission === "blocked" ? (
        <StatusButton palette={palette} label={t("Open phone settings")} onPress={() => void Linking.openSettings()} />
      ) : permission === "undetermined" ? (
        <StatusButton palette={palette} label={t("Turn on notifications")} onPress={() => void requestPermission()} />
      ) : null}
    </View>
  );
}

function StatusButton({ palette, label, onPress }: { palette: Palette; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.statusButton, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.statusButtonText, { color: palette.canvas }]}>{label}</Text>
    </Pressable>
  );
}

const ICON = 32;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  content: { paddingHorizontal: metrics.cardInset * 2 },
  title: { fontFamily: fonts.headline, fontSize: 30, lineHeight: 34, letterSpacing: -0.45, marginTop: 4, marginBottom: 16, paddingHorizontal: 4 },
  status: { borderRadius: metrics.cardRadius, padding: 18 },
  statusTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  bell: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  onDot: { position: "absolute", top: 12, right: 12, width: 10, height: 10, borderRadius: 5, borderWidth: 2.5 },
  statusText: { flex: 1 },
  statusTitle: { ...sans.semibold, fontSize: 16.5, lineHeight: 22 },
  statusBody: { ...sans.regular, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  statusButton: { height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginTop: 16 },
  statusButtonText: { ...sans.semibold, fontSize: 15 },
  sectionLabel: { ...sans.semibold, fontSize: 11, letterSpacing: 1.2, marginTop: 24, marginBottom: 8, paddingHorizontal: 16 },
  group: { borderRadius: metrics.cardRadius, paddingHorizontal: 16 },
  divider: { height: StyleSheet.hairlineWidth * 2, marginLeft: ICON + 12 },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  icon: { width: ICON, height: ICON, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1 },
  rowTitle: { ...sans.medium, fontSize: 16, lineHeight: 21 },
  rowPromise: { ...sans.regular, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  dim: { opacity: 0.45 },
  preview: { paddingLeft: ICON + 12, paddingBottom: 14 },
  soon: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  soonText: { ...sans.semibold, fontSize: 11, letterSpacing: 0.4 },
  fine: { ...sans.regular, fontSize: 12, lineHeight: 18, paddingHorizontal: 16, paddingTop: 10 },
});
