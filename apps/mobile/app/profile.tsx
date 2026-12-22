import { t } from "../src/lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Keyboard, Linking, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { router, Stack, useNavigation, usePreventRemove } from "expo-router";
import { PROFILE_NAME_MAX, normaliseProfileName, type User } from "@fr/shared";
import { COPY } from "../src/auth/copy";
import { updateProfile, uploadAvatar, useSession } from "../src/auth/session";
import { Avatar } from "../src/components/Avatar";
import { CameraIcon, GoogleMark, LockIcon, PhotoIcon, TrashIcon } from "../src/components/icons";
import { Sheet } from "../src/components/Sheet";
import {
  COUNTER_FROM,
  draftSource,
  googleNameOffer,
  isDirty,
  nameError,
  previewPicture,
  savePlan,
  type PhotoDraft,
} from "../src/lib/profile";
import { showToast } from "../src/toast";
import { fonts, metrics, type Palette, sans } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";
import { Text } from "../src/components/Text";

const T = COPY.profile;
const AVATAR = 104;
// The photo sheet slides away before the camera or library opens over it.
const AFTER_SHEET_MS = 320;

// Signed-in readers change the name and photo their account shows. Nothing is sent until Save; leaving with
// changes asks first. The email is Google's and is shown read-only, saying why.
export default function EditProfile() {
  const session = useSession();
  // Signed out from under the screen (elsewhere, or the session expired): there is nothing left to edit.
  useEffect(() => {
    if (session.status === "signedOut") router.back();
  }, [session.status]);
  if (session.status !== "signedIn") return null;
  return <Editor user={session.user} />;
}

function Editor({ user }: { user: User }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [name, setName] = useState(user.name ?? "");
  const [photo, setPhoto] = useState<PhotoDraft>({ kind: "keep" });
  // Errors show after leaving the field or pressing Save, never while typing.
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [done, setDone] = useState(false);
  const input = useRef<TextInputInstance>(null);

  const dirty = isDirty(name, photo, user);
  const invalid = nameError(name);
  const shownError = touched ? invalid : null;
  const canSave = dirty && !invalid && !saving;
  const picture = previewPicture(photo, user);
  const source = draftSource(photo, user);
  const googleName = googleNameOffer(name, user);
  const length = normaliseProfileName(name).length;

  // Cancel, Android back and the modal's swipe-down all ask before throwing changes away.
  usePreventRemove(dirty && !done, ({ data }) => {
    Keyboard.dismiss();
    Alert.alert(T.discardTitle, T.discardBody, [
      { text: T.keepEditing, style: "cancel" },
      { text: T.discard, style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  useEffect(() => {
    if (done) router.back();
  }, [done]);

  const save = async () => {
    Keyboard.dismiss();
    setTouched(true);
    if (!canSave) return;
    setSaving(true);
    setError(null);
    const plan = savePlan(name, photo, user);
    try {
      if (plan.upload) await uploadAvatar(plan.upload);
      if (Object.keys(plan.patch).length) await updateProfile(plan.patch);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({ message: T.saved });
      setDone(true);
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(T.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const choose = (from: "camera" | "library") => {
    setSheet(false);
    setTimeout(async () => {
      try {
        // Loaded on demand: the image modules are not needed until a photo is picked.
        const { pickPhoto } = await import("../src/auth/avatar");
        const picked = await pickPhoto(from);
        if (picked === "denied")
          Alert.alert(T.cameraDeniedTitle, T.cameraDeniedBody, [
            { text: T.notNow, style: "cancel" },
            { text: T.openSettings, onPress: () => void Linking.openSettings() },
          ]);
        else if (picked !== "cancelled") {
          setError(null);
          setPhoto({ kind: "upload", ...picked });
        }
      } catch {
        setError(T.photoFailed);
      }
    }, AFTER_SHEET_MS);
  };

  const pickSource = (next: "google" | "none") => {
    setSheet(false);
    // Picking the photo the account already has is no change at all.
    setPhoto(next === user.pictureSource ? { kind: "keep" } : { kind: next });
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas, paddingTop: insets.top }]}>
      {/* No swipe-down while there are changes: usePreventRemove asks from Cancel and back instead. */}
      <Stack.Screen options={{ gestureEnabled: !dirty }} />

      <View style={[styles.header, { borderBottomColor: palette.hairline }]}>
        <Pressable
          onPress={() => router.back()}
          disabled={saving}
          hitSlop={12}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancel, (pressed || saving) && { opacity: 0.5 }]}
        >
          <Text style={[styles.cancelText, { color: palette.body }]}>{T.cancel}</Text>
        </Pressable>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header" pointerEvents="none">
          {T.title}
        </Text>
        <Pressable
          onPress={() => void save()}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel={T.save}
          accessibilityState={{ disabled: !canSave, busy: saving }}
          style={({ pressed }) => [
            styles.save,
            { backgroundColor: canSave || saving ? palette.ink : palette.hairline },
            pressed && { opacity: 0.7 },
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={palette.canvas} />
          ) : (
            <Text style={[styles.saveText, { color: canSave ? palette.canvas : palette.muted }]}>{T.save}</Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        {error ? (
          <View style={[styles.banner, { backgroundColor: palette.card, borderColor: palette.left }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text style={[styles.bannerText, { color: palette.left }]}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.photo}>
          <Pressable
            onPress={() => setSheet(true)}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={`${T.photoSheet}. ${T.changePhoto}`}
            style={({ pressed }) => pressed && { opacity: 0.85 }}
          >
            <Avatar palette={palette} picture={picture} name={normaliseProfileName(name) || user.email} size={AVATAR} />
            <View style={[styles.badge, { backgroundColor: palette.ink, borderColor: palette.canvas }]}>
              <CameraIcon color={palette.canvas} size={16} />
            </View>
          </Pressable>
          <Pressable onPress={() => setSheet(true)} disabled={saving} hitSlop={10} accessible={false} style={({ pressed }) => pressed && { opacity: 0.5 }}>
            <Text style={[styles.changePhoto, { color: palette.ink }]}>{T.changePhoto}</Text>
          </Pressable>
        </View>

        <Label palette={palette}>{T.nameLabel}</Label>
        <Pressable
          onPress={() => input.current?.focus()}
          accessible={false}
          style={[styles.field, { backgroundColor: palette.card, borderColor: shownError ? palette.left : "transparent" }]}
        >
          <TextInput
            ref={input}
            value={name}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
            onBlur={() => setTouched(true)}
            onSubmitEditing={() => void save()}
            placeholder={T.namePlaceholder}
            placeholderTextColor={palette.muted}
            maxLength={PROFILE_NAME_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            autoComplete="name"
            textContentType="name"
            returnKeyType="done"
            editable={!saving}
            selectionColor={palette.ink}
            accessibilityLabel={T.nameLabel}
            accessibilityHint={shownError ?? undefined}
            style={[styles.input, { color: palette.ink }]}
          />
        </Pressable>
        <View style={styles.below}>
          {shownError ? (
            <Text style={[styles.help, styles.grow, { color: palette.left }]} accessibilityLiveRegion="polite">
              {shownError}
            </Text>
          ) : googleName ? (
            <Pressable
              onPress={() => setName(googleName)}
              disabled={saving}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [styles.grow, pressed && { opacity: 0.5 }]}
            >
              <Text style={[styles.help, styles.link, { color: palette.muted, textDecorationColor: palette.muted }]} numberOfLines={1}>
                {T.useGoogleName(googleName)}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.grow} />
          )}
          {length >= COUNTER_FROM ? (
            <Text style={[styles.help, styles.counter, { color: palette.muted }]} accessibilityLabel={t("{n} of {max} characters", { n: length, max: PROFILE_NAME_MAX })}>
              {length}/{PROFILE_NAME_MAX}
            </Text>
          ) : null}
        </View>

        <Label palette={palette}>{T.emailLabel}</Label>
        <View
          style={[styles.field, styles.readOnly, { backgroundColor: palette.card }]}
          accessible
          accessibilityLabel={`${T.emailLabel}, ${user.email}. ${T.emailNote}`}
        >
          <Text style={[styles.input, styles.grow, { color: palette.muted }]} numberOfLines={1}>
            {user.email}
          </Text>
          <LockIcon color={palette.muted} />
        </View>
        <Text style={[styles.help, styles.note, { color: palette.muted }]}>{T.emailNote}</Text>

        <Text style={[styles.footnote, { color: palette.muted }]}>{T.footnote}</Text>
      </ScrollView>

      <Sheet palette={palette} visible={sheet} title={T.photoSheet} centerTitle onClose={() => setSheet(false)}>
        <SheetRow palette={palette} icon={<CameraIcon color={palette.ink} />} label={T.takePhoto} onPress={() => choose("camera")} />
        <SheetRow palette={palette} icon={<PhotoIcon color={palette.ink} />} label={T.choosePhoto} onPress={() => choose("library")} />
        {user.googlePictureUrl && source !== "google" ? (
          <SheetRow palette={palette} icon={<GoogleMark size={20} />} label={T.googlePhoto} onPress={() => pickSource("google")} />
        ) : null}
        {picture ? (
          <SheetRow palette={palette} icon={<TrashIcon color={palette.left} />} label={T.removePhoto} danger onPress={() => pickSource("none")} />
        ) : null}
      </Sheet>
    </View>
  );
}

function Label({ palette, children }: { palette: Palette; children: string }) {
  return <Text style={[styles.label, { color: palette.muted }]}>{children.toUpperCase()}</Text>;
}

type SheetRowProps = { palette: Palette; icon: ReactNode; label: string; danger?: boolean; onPress: () => void };

function SheetRow({ palette, icon, label, danger, onPress }: SheetRowProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.sheetRow, pressed && { opacity: 0.5 }]}>
      <View style={styles.sheetIcon}>{icon}</View>
      <Text style={[styles.sheetLabel, { color: danger ? palette.left : palette.ink }, danger && sans.semibold]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cancel: { minHeight: 44, justifyContent: "center" },
  cancelText: { ...sans.medium, fontSize: 16 },
  title: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    fontFamily: fonts.headline,
    fontSize: 19,
    letterSpacing: -0.25,
    includeFontPadding: false,
  },
  save: { minWidth: 72, height: 36, paddingHorizontal: 18, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  saveText: { ...sans.semibold, fontSize: 15 },
  content: { paddingHorizontal: metrics.cardInset * 2 + 4, paddingTop: 20 },
  banner: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 },
  bannerText: { ...sans.medium, fontSize: 14, lineHeight: 20 },
  photo: { alignItems: "center", gap: 12, marginBottom: 28 },
  badge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  changePhoto: { ...sans.semibold, fontSize: 15 },
  label: { ...sans.semibold, fontSize: 11, letterSpacing: 1.2, marginBottom: 8, paddingHorizontal: 4 },
  field: { minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: "center" },
  readOnly: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: { ...sans.regular, fontSize: 17, paddingVertical: 12, includeFontPadding: false },
  below: { flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 20, marginTop: 8, marginBottom: 22, paddingHorizontal: 4 },
  grow: { flex: 1 },
  help: { ...sans.regular, fontSize: 13, lineHeight: 18 },
  link: { textDecorationLine: "underline" },
  counter: { fontVariant: ["tabular-nums"] },
  note: { marginTop: 8, paddingHorizontal: 4 },
  footnote: { ...sans.regular, fontSize: 13, lineHeight: 18, textAlign: "center", marginTop: 36 },
  sheetRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 14 },
  sheetIcon: { width: 24, alignItems: "center" },
  sheetLabel: { ...sans.medium, fontSize: 16 },
});
