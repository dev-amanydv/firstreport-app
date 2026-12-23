import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { SEARCH_QUERY_MAX } from "@fr/shared";
import { CloseIcon, SearchIcon } from "../icons";
import { type Palette, sans } from "../../theme/tokens";
import { t } from "../../lib/i18n";
import { Text } from "../Text";

type Props = {
  palette: Palette;
  value: string;
  active: boolean;
  placeholder?: string;
  onChange: (text: string) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onCancel: () => void;
};

export function SearchBar({ palette, value, active, placeholder, onChange, onFocus, onSubmit, onCancel }: Props) {
  return (
    <View style={styles.row}>
      <View style={[styles.field, { backgroundColor: palette.card }]}>
        <SearchIcon color={palette.muted} />
        <TextInput
          value={value}
          onChangeText={onChange}
          onFocus={onFocus}
          onSubmitEditing={onSubmit}
          placeholder={placeholder ?? t("Search news, people, places")}
          placeholderTextColor={palette.muted}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={SEARCH_QUERY_MAX}
          accessibilityLabel={placeholder ?? t("Search the news")}
          style={[styles.input, { color: palette.ink }]}
        />
        {value ? (
          <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel={t("Clear search")} hitSlop={10}>
            <CloseIcon color={palette.muted} size={18} />
          </Pressable>
        ) : null}
      </View>
      {active ? (
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.5 }}>
          <Text style={[styles.cancel, { color: palette.ink }]}>{t("Cancel")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  field: { flex: 1, height: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 },
  input: { flex: 1, height: 44, ...sans.regular, fontSize: 16, paddingVertical: 0, includeFontPadding: false },
  cancel: { ...sans.semibold, fontSize: 15 },
});
