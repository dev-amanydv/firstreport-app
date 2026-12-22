import { Pressable, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { LANGUAGES } from "@fr/shared";
import { t, type Lang } from "../lib/i18n";
import { type Palette, sans } from "../theme/tokens";
import { CheckIcon } from "./icons";
import { Text } from "./Text";

// Each language in its own script, so it can be found from the other one.
export const LANGUAGE_NAMES: Record<Lang, string> = { en: "English", hi: "हिंदी" };

type Props = { palette: Palette; value: Lang; onChange: (lang: Lang) => void };

export function LanguagePicker({ palette, value, onChange }: Props) {
  return (
    <View accessibilityRole="radiogroup" style={styles.list}>
      {LANGUAGES.map((lang) => {
        const selected = lang === value;
        return (
          <Pressable
            key={lang}
            onPress={() => {
              if (!selected) void Haptics.selectionAsync();
              onChange(lang);
            }}
            accessibilityRole="radio"
            accessibilityLabel={LANGUAGE_NAMES[lang]}
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => [styles.row, { borderColor: selected ? palette.ink : palette.hairline }, pressed && { opacity: 0.6 }]}
          >
            <Text style={[styles.name, { color: palette.ink }]}>{LANGUAGE_NAMES[lang]}</Text>
            {selected ? <CheckIcon color={palette.ink} size={20} /> : null}
          </Pressable>
        );
      })}
      <Text style={[styles.note, { color: palette.muted }]}>{t("News and the app change together. Some stories stay in English.")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, paddingTop: 4, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 56, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 18 },
  name: { ...sans.medium, fontSize: 17, lineHeight: 24 },
  note: { ...sans.regular, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 6 },
});
