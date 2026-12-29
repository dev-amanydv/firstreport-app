import { LANGUAGE_NAMES, LanguagePicker } from "../../src/components/LanguagePicker";
import { chooseLanguage, useLang } from "../../src/language";
import { useAppConfig } from "../../src/api/client";
import type { Words } from "../../src/lib/i18n";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useIsFocused } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { AppRelease, User } from "@fr/shared";
import { APP_VERSION, markUpdateSeen, openStore, useAppUpdate } from "../../src/appUpdate";
import { COPY, LEGAL } from "../../src/auth/copy";
import { signInOffered } from "../../src/auth/offered";
import { deleteAccount, signOut, useSession } from "../../src/auth/session";
import { useSignIn } from "../../src/auth/useSignIn";
import {
  BellIcon,
  BookmarkIcon,
  ChevronIcon,
  CompassIcon,
  ContrastIcon,
  DocumentIcon,
  FlameIcon,
  LanguageIcon,
  MailIcon,
  PencilIcon,
  PersonIcon,
  PinIcon,
  QuizIcon,
  ShieldIcon,
  SignOutIcon,
  SparkIcon,
} from "../../src/components/icons";
import { AppearancePicker } from "../../src/components/AppearancePicker";
import { Avatar } from "../../src/components/Avatar";
import { Sheet } from "../../src/components/Sheet";
import { Bone, Shimmer } from "../../src/components/Skeleton";
import { AppIcon } from "../../src/components/UpdateNotes";
import { UpdateSheet } from "../../src/components/UpdateSheet";
import type { AppearanceChoice } from "../../src/lib/appearance";
import { placeName } from "../../src/lib/place";
import { prefsSummary } from "../../src/lib/notifications";
import { visibleStreak } from "../../src/lib/streak";
import { useNotifications } from "../../src/notifications";
import { usePlace } from "../../src/place";
import { useSaved } from "../../src/saved";
import { useStreak } from "../../src/streak";
import { fonts, metrics, type Palette, sans } from "../../src/theme/tokens";
import { showToast } from "../../src/toast";
import { setAppearance, useAppearance, usePalette } from "../../src/theme/useTheme";
import { t } from "../../src/lib/i18n";
import { Text } from "../../src/components/Text";

const APPEARANCE_LABELS: Record<AppearanceChoice, Words> = { system: "System", light: "Light", dark: "Dark" };

// Laid out like a signed-in account page for everyone: the header shows Log in / Sign up until there is
// a profile to show, and the Account section appears once signed in. Where sign-in is not offered (iPhone) the
// signed-out page simply has no header.
export default function Account() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const appearance = useAppearance();
  const [picker, setPicker] = useState(false);
  const lang = useLang();
  const config = useAppConfig();
  const [languages, setLanguages] = useState(false);
  const saved = useSaved();
  const place = usePlace();
  const streak = useStreak();
  const streakDays = visibleStreak(streak, new Date());
  const notify = useNotifications();
  const signedIn = session.status === "signedIn";
  const { release, status: updateStatus } = useAppUpdate();
  // Seeing the notice here clears the dot on the tab. The tab is mounted all along, so only when it is in front.
  const focused = useIsFocused();
  const newVersion = updateStatus === "available" ? release!.version : null;
  useEffect(() => {
    if (focused && newVersion) markUpdateSeen(newVersion);
  }, [focused, newVersion]);

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t("Account")}
        </Text>

        {signedIn ? (
          <Profile palette={palette} user={session.user} />
        ) : !signInOffered ? null : session.status === "loading" ? (
          <HeaderSkeleton palette={palette} />
        ) : (
          <SignedOutHeader palette={palette} />
        )}

        {newVersion ? <UpdatePanel palette={palette} release={release!} /> : null}

        <Section palette={palette} label={t("Your reading")}>
          <Row
            palette={palette}
            icon={BookmarkIcon}
            label={t("Saved stories")}
            value={saved.length ? String(saved.length) : undefined}
            onPress={() => router.push("/saved")}
          />
          <Row
            palette={palette}
            icon={FlameIcon}
            label={t("Reading streak")}
            value={streak.best ? t("{days} · best {n}", { days: streakDays === 1 ? t("1 day") : t("{n} days", { n: streakDays }), n: streak.best }) : t("Not started")}
          />
          <Row palette={palette} icon={QuizIcon} label={t("Daily quiz")} onPress={() => router.push("/quiz")} />
          <Row palette={palette} icon={SparkIcon} label={t("Followed stories")} soon />
        </Section>

        <Section palette={palette} label={t("Preferences")}>
          <Row
            palette={palette}
            icon={BellIcon}
            label={t("Notifications")}
            value={notify.permission === "unknown" ? undefined : prefsSummary(notify.prefs, notify.permission)}
            onPress={() => router.push("/notifications")}
          />
          <Row
            palette={palette}
            icon={ContrastIcon}
            label={t("Appearance")}
            value={t(APPEARANCE_LABELS[appearance])}
            onPress={() => setPicker(true)}
          />
          {/* Kept for a reader already in Hindi even if the server stops offering it, so they can go back. */}
          {(config.data?.languages?.length ?? 0) > 1 || lang !== "en" ? (
            <Row palette={palette} icon={LanguageIcon} label={t("Language")} value={LANGUAGE_NAMES[lang]} onPress={() => setLanguages(true)} />
          ) : null}
          {config.data?.local || place ? (
            <Row
              palette={palette}
              icon={PinIcon}
              label={t("News location")}
              value={place ? placeName(place) : t("Not set")}
              onPress={() => router.push("/place")}
            />
          ) : null}
        </Section>

        <Section palette={palette} label={t("About")}>
          <Row palette={palette} icon={CompassIcon} label={t("Replay the tour")} onPress={() => router.push("/tour")} />
          <LegalRow palette={palette} icon={ShieldIcon} label={t("Privacy policy")} url={LEGAL.privacyUrl} />
          <LegalRow palette={palette} icon={DocumentIcon} label={t("Terms of use")} url={LEGAL.termsUrl} />
          <LegalRow palette={palette} icon={MailIcon} label={t("Contact us")} url={LEGAL.contactUrl} />
          <Row palette={palette} label={t("Version {v}", { v: APP_VERSION })} value={release && updateStatus === "none" ? t("Up to date") : undefined} muted />
        </Section>

        {signedIn ? <AccountActions palette={palette} /> : null}
      </ScrollView>

      {/* Choosing applies the theme and closes the sheet at once. */}
      <Sheet palette={palette} visible={picker} title={t("Appearance")} centerTitle onClose={() => setPicker(false)}>
        <AppearancePicker
          palette={palette}
          value={appearance}
          onChange={(choice) => {
            setAppearance(choice);
            setPicker(false);
          }}
        />
      </Sheet>

      <Sheet palette={palette} visible={languages} title={t("Language")} centerTitle onClose={() => setLanguages(false)}>
        <LanguagePicker
          palette={palette}
          value={lang}
          onChange={(next) => {
            setLanguages(false);
            if (next !== lang) chooseLanguage(next);
          }}
        />
      </Sheet>
    </View>
  );
}

// While the saved session is read: the avatar, two lines and the buttons' shapes.
function HeaderSkeleton({ palette }: { palette: Palette }) {
  return (
    <View style={[styles.panel, styles.header, { backgroundColor: palette.card }]}>
      <Shimmer palette={palette} label={t("Loading your account")}>
        <View style={styles.headerTop}>
          <Bone height={64} width={64} radius={32} />
          <View style={styles.who}>
            <Bone height={16} width="55%" />
            <Bone height={12} width="85%" style={{ marginTop: 8 }} />
          </View>
        </View>
        <View style={styles.buttons}>
          <Bone height={48} width="auto" radius={24} style={{ flex: 1 }} />
          <Bone height={48} width="auto" radius={24} style={{ flex: 1 }} />
        </View>
      </Shimmer>
    </View>
  );
}

function SignedOutHeader({ palette }: { palette: Palette }) {
  const signIn = useSignIn();
  // Google is the only provider, so both buttons run the same flow: a first visit creates the account.
  const [pressed, setPressed] = useState<"logIn" | "signUp" | null>(null);
  const busy = signIn.state.status === "busy";
  const error = signIn.state.status === "error" ? signIn.state.message : null;
  const start = (which: "logIn" | "signUp") => {
    setPressed(which);
    void signIn.start();
  };

  return (
    <View style={[styles.panel, styles.header, { backgroundColor: palette.card }]}>
      <View style={styles.headerTop}>
        <View style={[styles.avatar, styles.avatarEmpty, { backgroundColor: palette.hairline }]}>
          <PersonIcon color={palette.muted} size={28} />
        </View>
        <View style={styles.who}>
          <Text style={[styles.name, { color: palette.ink }]}>{COPY.account.signedOutTitle}</Text>
          <Text style={[styles.whoBody, { color: palette.muted }]}>{COPY.account.signedOutBody}</Text>
        </View>
      </View>
      <View style={styles.buttons}>
        <AuthButton
          palette={palette}
          label={COPY.account.logIn}
          filled={false}
          busy={busy && pressed === "logIn"}
          disabled={busy}
          onPress={() => start("logIn")}
        />
        <AuthButton
          palette={palette}
          label={COPY.account.signUp}
          filled
          busy={busy && pressed === "signUp"}
          disabled={busy}
          onPress={() => start("signUp")}
        />
      </View>
      {error ? (
        <Text style={[styles.error, { color: palette.left }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : (
        <Text style={[styles.caption, { color: palette.muted }]}>{COPY.account.viaGoogle}</Text>
      )}
    </View>
  );
}

type AuthButtonProps = { palette: Palette; label: string; filled: boolean; busy: boolean; disabled: boolean; onPress: () => void };

function AuthButton({ palette, label, filled, busy, disabled, onPress }: AuthButtonProps) {
  const text = filled ? palette.card : palette.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled }}
      style={({ pressed }) => [
        styles.authButton,
        filled ? { backgroundColor: palette.ink } : { borderColor: palette.ink, borderWidth: 1.5 },
        (pressed || (disabled && !busy)) && { opacity: 0.6 },
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={text} /> : <Text style={[styles.authLabel, { color: text }]}>{label}</Text>}
    </Pressable>
  );
}

// The photo (tap to edit, with a pencil badge), name and email, then Edit profile where signed-out readers
// see Log in / Sign up.
function Profile({ palette, user }: { palette: Palette; user: User }) {
  const edit = () => router.push("/profile");
  return (
    <View style={[styles.panel, styles.header, { backgroundColor: palette.card }]}>
      <View style={styles.headerTop}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          accessibilityLabel={COPY.profile.edit}
          style={({ pressed }) => pressed && { opacity: 0.85 }}
        >
          <Avatar palette={palette} picture={user.pictureUrl} name={user.name ?? user.email} size={64} />
          <View style={[styles.pencil, { backgroundColor: palette.ink, borderColor: palette.card }]}>
            <PencilIcon color={palette.card} size={12} />
          </View>
        </Pressable>
        <View style={styles.who}>
          {user.name ? (
            <Text style={[styles.name, { color: palette.ink }]} numberOfLines={1}>
              {user.name}
            </Text>
          ) : null}
          <Text style={[styles.whoBody, { color: palette.muted }]} numberOfLines={1}>
            {user.email}
          </Text>
        </View>
      </View>
      <View style={styles.buttons}>
        <AuthButton palette={palette} label={COPY.profile.edit} filled={false} busy={false} disabled={false} onPress={edit} />
      </View>
    </View>
  );
}

// A newer version is in the store. The words open "What's new"; the button goes straight to the store.
function UpdatePanel({ palette, release }: { palette: Palette; release: AppRelease }) {
  const [open, setOpen] = useState(false);
  const update = async () => {
    if (!(await openStore(release.url))) showToast({ message: t("Couldn't open the store. Try again later.") });
  };
  return (
    <View style={[styles.panel, styles.update, { backgroundColor: palette.card }]}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t("Update available")}. ${t("See what's new in {v}", { v: release.version })}`}
        style={({ pressed }) => [styles.updateWords, pressed && { opacity: 0.5 }]}
      >
        <AppIcon size={40} />
        <View style={styles.who}>
          <Text style={[styles.updateTitle, { color: palette.ink }]}>{t("Update available")}</Text>
          <Text style={[styles.whoBody, { color: palette.muted }]}>{t("See what's new in {v}", { v: release.version })}</Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => void update()}
        accessibilityRole="button"
        hitSlop={6}
        style={({ pressed }) => [styles.updateButton, { backgroundColor: palette.ink }, pressed && { opacity: 0.6 }]}
      >
        <Text style={[styles.authLabel, { color: palette.card }]}>{t("Update")}</Text>
      </Pressable>
      <UpdateSheet palette={palette} release={release} visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

function AccountActions({ palette }: { palette: Palette }) {
  const [busy, setBusy] = useState(false);

  const confirmDelete = () =>
    Alert.alert(
      t("Delete your account?"),
      t("Your FirstReport account, sign-in and saved stories are removed for good. You can keep reading without one."),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Delete"),
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await deleteAccount();
            } catch {
              Alert.alert(t("Couldn't delete your account"), t("Check your connection and try again."));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  return (
    <Section palette={palette} label={t("Account")}>
      <Row palette={palette} icon={SignOutIcon} label={t("Sign out")} disabled={busy} onPress={() => void signOut()} />
      <Row palette={palette} label={t("Delete account")} danger disabled={busy} onPress={confirmDelete} />
    </Section>
  );
}

function Section({ palette, label, children }: { palette: Palette; label: string; children: ReactNode }) {
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: palette.muted }]} accessibilityRole="header">
        {label.toUpperCase()}
      </Text>
      <View style={[styles.panel, styles.group, { backgroundColor: palette.card }]}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={[styles.divider, { backgroundColor: palette.hairline }]} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type RowProps = {
  palette: Palette;
  label: string;
  icon?: (props: { color: string; size?: number }) => ReactNode;
  value?: string;
  soon?: boolean;
  muted?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

function Row({ palette, label, icon: Icon, value, soon, muted, danger, disabled, onPress }: RowProps) {
  const ink = danger ? palette.left : muted || soon ? palette.muted : palette.ink;
  const content = (
    <>
      {Icon ? (
        <View style={styles.icon}>
          <Icon color={ink} size={22} />
        </View>
      ) : null}
      <Text style={[styles.rowLabel, { color: ink }, danger && styles.danger]} numberOfLines={1}>
        {label}
      </Text>
      {value ? <Text style={[styles.rowValue, { color: palette.muted }]}>{value}</Text> : null}
      {soon ? (
        <View style={[styles.soon, { backgroundColor: palette.hairline }]}>
          <Text style={[styles.soonText, { color: palette.muted }]}>{COPY.account.soon}</Text>
        </View>
      ) : null}
      {onPress && !danger ? <ChevronIcon color={palette.muted} /> : null}
    </>
  );
  if (!onPress)
    return (
      <View style={styles.row} accessible accessibilityLabel={soon ? t("{label}, coming soon", { label }) : label}>
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.row, (pressed || disabled) && { opacity: 0.5 }]}
    >
      {content}
    </Pressable>
  );
}

// Opens the page once its URL is set (M7); until then it reads "Soon".
function LegalRow({ palette, icon, label, url }: { palette: Palette; icon: RowProps["icon"]; label: string; url: string }) {
  return url ? (
    <Row palette={palette} icon={icon} label={label} onPress={() => void WebBrowser.openBrowserAsync(url)} />
  ) : (
    <Row palette={palette} icon={icon} label={label} soon />
  );
}

const ICON_COLUMN = 38;

const styles = StyleSheet.create({
  screen: { paddingHorizontal: metrics.cardInset * 2, paddingBottom: 32 },
  title: { fontFamily: fonts.headline, fontSize: 30, lineHeight: 34, letterSpacing: -0.45, marginBottom: 16, paddingHorizontal: 4 },
  panel: { borderRadius: metrics.cardRadius },
  header: { padding: 20 },
  headerTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  pencil: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  who: { flex: 1, gap: 3 },
  name: { ...sans.semibold, fontSize: 18, lineHeight: 24 },
  whoBody: { ...sans.regular, fontSize: 14, lineHeight: 20 },
  buttons: { flexDirection: "row", gap: 10, marginTop: 18 },
  authButton: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  authLabel: { ...sans.semibold, fontSize: 15 },
  caption: { ...sans.regular, fontSize: 12, lineHeight: 16, textAlign: "center", marginTop: 10 },
  error: { ...sans.medium, fontSize: 13, lineHeight: 18, textAlign: "center", marginTop: 10 },
  update: { marginTop: 12, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  updateWords: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  updateTitle: { ...sans.semibold, fontSize: 16, lineHeight: 21 },
  updateButton: { minHeight: 40, borderRadius: 20, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  section: { marginTop: 24 },
  sectionLabel: { ...sans.semibold, fontSize: 11, letterSpacing: 1.2, marginBottom: 8, paddingHorizontal: 16 },
  group: { paddingHorizontal: 16 },
  divider: { height: StyleSheet.hairlineWidth * 2, marginLeft: ICON_COLUMN },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: ICON_COLUMN - 8, alignItems: "flex-start" },
  rowLabel: { flex: 1, ...sans.medium, fontSize: 16 },
  rowValue: { ...sans.regular, fontSize: 15 },
  danger: { ...sans.semibold },
  soon: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  soonText: { ...sans.semibold, fontSize: 11, letterSpacing: 0.4 },
});
