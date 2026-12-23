import { Fragment, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { searchPlaces, type Place } from "@fr/shared";
import { SearchBar } from "../src/components/explore/SearchBar";
import { CheckIcon, CloseIcon, PinIcon } from "../src/components/icons";
import { Text } from "../src/components/Text";
import { t } from "../src/lib/i18n";
import { placeLabel, placeName } from "../src/lib/place";
import { locate, type Located } from "../src/locate";
import { choosePlace, usePlace } from "../src/place";
import { fonts, metrics, type Palette, sans } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";

// Where local news comes from: the phone's approximate location, asked for only on a tap here, or a place from the
// list. Opened by the "Near you" tab and Account → News location.
export default function PlaceScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const chosen = usePlace();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => searchPlaces(query), [query]);

  const pick = (place: Place | null) => {
    choosePlace(place);
    router.back();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: palette.canvas }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t("News location")}
        </Text>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t("Close")} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.5 }}>
          <CloseIcon color={palette.ink} size={24} />
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      >
        <Text style={[styles.lead, { color: palette.muted }]}>{t("News from this place comes first, and gets its own tab.")}</Text>
        <Detect palette={palette} onPick={pick} />
        <View style={styles.search}>
          <SearchBar
            palette={palette}
            value={query}
            active={false}
            placeholder={t("Search city or state")}
            onChange={setQuery}
            onFocus={() => {}}
            onSubmit={() => {}}
            onCancel={() => {}}
          />
        </View>

        {chosen && !query ? (
          <View style={[styles.group, { backgroundColor: palette.card }]}>
            <PlaceRow palette={palette} label={placeLabel(chosen)} selected />
            <View style={[styles.divider, { backgroundColor: palette.hairline }]} />
            <PlaceRow palette={palette} label={t("Remove location")} muted onPress={() => pick(null)} />
          </View>
        ) : null}

        {groups.map(({ state, cities }) => (
          <View key={state.id} style={[styles.group, { backgroundColor: palette.card }]}>
            <PlaceRow palette={palette} label={placeName(state)} strong selected={chosen?.id === state.id} onPress={() => pick(state)} />
            {cities.map((city) => (
              <Fragment key={city.id}>
                <View style={[styles.divider, { backgroundColor: palette.hairline }]} />
                <PlaceRow palette={palette} label={placeName(city)} indent selected={chosen?.id === city.id} onPress={() => pick(city)} />
              </Fragment>
            ))}
          </View>
        ))}
        {groups.length ? null : <Text style={[styles.none, { color: palette.muted }]}>{t("No place found. Try the state's name.")}</Text>}
      </ScrollView>
    </View>
  );
}

// "Use my location", then the place it found, to confirm before anything changes.
function Detect({ palette, onPick }: { palette: Palette; onPick: (place: Place) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Located | null>(null);
  const run = async () => {
    setBusy(true);
    setResult(null);
    setResult(await locate());
    setBusy(false);
  };

  if (result?.status === "found") {
    const { place } = result;
    return (
      <View style={[styles.detect, { backgroundColor: palette.card }]}>
        <Text style={[styles.found, { color: palette.ink }]} accessibilityLiveRegion="polite">
          {t("You seem to be in {place}.", { place: placeLabel(place) })}
        </Text>
        <Pressable
          onPress={() => onPick(place)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.buttonText, { color: palette.canvas }]}>{t("Show {place} news", { place: placeName(place) })}</Text>
        </Pressable>
      </View>
    );
  }

  // Android and iOS stop showing their dialog after a refusal; only the phone's settings can undo that.
  const blocked = result?.status === "denied" && !result.canAskAgain;
  const label = blocked ? t("Open phone settings") : t("Use my location");
  // Back from the settings, the button asks again.
  const openSettings = () => {
    setResult(null);
    void Linking.openSettings();
  };
  return (
    <View style={[styles.detect, { backgroundColor: palette.card }]}>
      <Pressable
        onPress={() => (blocked ? openSettings() : void run())}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: busy }}
        style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.7 }]}
      >
        {busy ? <ActivityIndicator size="small" color={palette.canvas} /> : <PinIcon color={palette.canvas} size={18} />}
        <Text style={[styles.buttonText, { color: palette.canvas }]}>{label}</Text>
      </Pressable>
      <Text style={[styles.note, { color: palette.muted }]} accessibilityLiveRegion="polite">
        {result?.status === "denied"
          ? t("Location is off for FirstReport. You can pick a place below.")
          : result?.status === "failed"
            ? t("Couldn't find your place. Pick it below.")
            : t("Approximate location, used once and never sent to us.")}
      </Text>
    </View>
  );
}

type RowProps = { palette: Palette; label: string; strong?: boolean; indent?: boolean; muted?: boolean; selected?: boolean; onPress?: () => void };

function PlaceRow({ palette, label, strong, indent, muted, selected = false, onPress }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.row, indent && styles.indent, pressed && { opacity: 0.5 }]}
    >
      <Text style={[strong ? styles.state : styles.city, { color: muted ? palette.muted : palette.ink }]}>{label}</Text>
      {selected ? <CheckIcon color={palette.ink} size={20} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 14, paddingBottom: 6 },
  title: { fontFamily: fonts.headline, fontSize: 28, lineHeight: 33, letterSpacing: -0.4 },
  content: { paddingHorizontal: metrics.cardInset * 2, gap: 12 },
  lead: { ...sans.regular, fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  detect: { borderRadius: metrics.cardRadius, padding: 16, gap: 10 },
  found: { ...sans.medium, fontSize: 16, lineHeight: 22, textAlign: "center" },
  button: { minHeight: 48, borderRadius: 24, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  buttonText: { ...sans.semibold, fontSize: 16, lineHeight: 22 },
  note: { ...sans.regular, fontSize: 13, lineHeight: 18, textAlign: "center" },
  search: { marginVertical: 2 },
  group: { borderRadius: metrics.cardRadius, paddingHorizontal: 16 },
  divider: { height: StyleSheet.hairlineWidth * 2 },
  row: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10 },
  indent: { paddingLeft: 14 },
  state: { ...sans.semibold, fontSize: 16, lineHeight: 22 },
  city: { ...sans.regular, fontSize: 16, lineHeight: 22 },
  none: { ...sans.regular, fontSize: 15, lineHeight: 21, textAlign: "center", paddingVertical: 24 },
});
