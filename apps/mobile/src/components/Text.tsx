import { isValidElement, type ReactNode } from "react";
import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { isDevanagari } from "../lib/i18n";
import { fonts } from "../theme/tokens";

const SERIF: Record<string, string> = { [fonts.headline]: fonts.headlineHindi, [fonts.reading]: fonts.readingHindi };
// Devanagari stands taller than Latin at the same size, so headlines are set a little smaller and every line gets
// room for the marks above and below it.
const HEADLINE_SCALE = 0.92;
const LINE_HEIGHT = 1.45;

function hasHindi(node: ReactNode): boolean {
  if (typeof node === "string") return isDevanagari(node);
  if (Array.isArray(node)) return node.some(hasHindi);
  return isValidElement<{ children?: ReactNode }>(node) && hasHindi(node.props.children);
}

// The app's Text. Hindi gets its own serif, taller lines and no letter spacing (which would break the line that
// joins the letters); English is untouched. It goes by the words themselves, so mixed screens come out right.
export function Text(props: TextProps) {
  if (!hasHindi(props.children)) return <NativeText {...props} />;
  const style = StyleSheet.flatten(props.style) ?? {};
  const size = (style.fontSize ?? 0) * (style.fontFamily === fonts.headline ? HEADLINE_SCALE : 1);
  const serif = style.fontFamily ? SERIF[style.fontFamily] : undefined;
  return (
    <NativeText
      {...props}
      style={[
        style,
        { letterSpacing: 0 },
        serif ? { fontFamily: serif } : null,
        size ? { fontSize: size, lineHeight: Math.max(style.lineHeight ?? 0, Math.ceil(size * LINE_HEIGHT)) } : null,
      ]}
    />
  );
}
