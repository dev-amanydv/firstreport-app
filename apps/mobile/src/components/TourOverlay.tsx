import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Pressable, StyleSheet, View, type HostInstance, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { panelTop, TOUR_COPY, type Box, type TourStep } from "../lib/tour";
import type { TourHooks } from "../tour";
import { fonts, type Palette, sans } from "../theme/tokens";
import { Glass, glassShadow } from "./Glass";
import { t } from "../lib/i18n";
import { Text } from "./Text";

type Props = {
  palette: Palette;
  step: TourStep;
  // The steps that point at a control, for the dots.
  steps: TourStep[];
  targets: TourHooks["targets"];
  // The whole card: where the spotlight starts, and what it opens up to at the end.
  card: RefObject<HostInstance | null>;
  // Faded out while a sheet is open over the card.
  hidden: boolean;
  onNext: () => void;
  onFinish: () => void;
};

// Room around the highlighted control, and the hole's corner radius.
const PAD = 6;
const RADIUS = 18;
const SIDE = 16;
const GAP = 16;
const MARGIN = 12;
const PANEL_RADIUS = 24;
// The spotlight glides between controls: quick, settled, no wobble.
const GLIDE = { damping: 22, stiffness: 190, mass: 0.9 };
const FADE = { duration: 200, easing: Easing.out(Easing.quad) };
const TEXT_OUT = { duration: 90 };
const TEXT_IN = { duration: 160 };

type Holes = Partial<Record<TourStep | "card", Box>>;

// Dims everything but the control the current step is about. One hole and one coach panel for the whole tour:
// the hole glides from control to control on the UI thread and the panel's words cross-fade, so nothing
// remounts between steps. Four near-transparent Views around the hole take every touch outside it, so only the
// real control can be used (a View with a background stops gesture-handler reaching beneath it).
export function TourOverlay({ palette, step, steps, targets, card, hidden, onNext, onFinish }: Props) {
  const reduceMotion = useReducedMotion();
  const root = useRef<HostInstance>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [holes, setHoles] = useState<Holes | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);

  const hx = useSharedValue(0);
  const hy = useSharedValue(0);
  const hw = useSharedValue(0);
  const hh = useSharedValue(0);
  const top = useSharedValue(0);
  const shown = useSharedValue(0);
  const scrim = useSharedValue(1);
  const placed = useRef(false);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
  };

  // Every control is measured once the screen has laid out; the card does not move during the tour.
  useEffect(() => {
    if (!size) return;
    let live = true;
    const frame = requestAnimationFrame(() => {
      const node = root.current;
      if (!node) return;
      node.measureInWindow((rootX, rootY) => {
        const entries: [TourStep | "card", RefObject<HostInstance | null>][] = [
          ["card", card],
          ["history", targets.history],
          ["summary", targets.summary],
          ["save", targets.save],
        ];
        const found: Holes = {};
        let pending = entries.length;
        for (const [name, ref] of entries) {
          const target = ref.current;
          if (!target) {
            pending -= 1;
            continue;
          }
          target.measureInWindow((x, y, width, height) => {
            if (width && height) {
              const pad = name === "card" ? 0 : PAD;
              found[name] = { x: x - rootX - pad, y: y - rootY - pad, width: width + pad * 2, height: height + pad * 2 };
            }
            pending -= 1;
            if (pending === 0 && live) setHoles(found);
          });
        }
        if (pending === 0 && live) setHoles(found);
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [size, card, targets]);

  // The hole for this step; the last step opens up to the whole card.
  const hole = holes ? (step === "done" ? holes.card : (holes[step] ?? holes.card)) : undefined;

  useEffect(() => {
    if (!hole || !size || !panelHeight) return;
    const target =
      step === "done" ? size.height - MARGIN * 2 - panelHeight : panelTop(hole, size.height, panelHeight, GAP, MARGIN);
    const move = (value: SharedValue<number>, to: number) => {
      value.value = reduceMotion ? withTiming(to, { duration: 0 }) : withSpring(to, GLIDE);
    };
    if (!placed.current) {
      // Enter: the spotlight starts around the whole card and closes in on the first control.
      placed.current = true;
      const from = holes?.card ?? hole;
      hx.value = from.x;
      hy.value = from.y;
      hw.value = from.width;
      hh.value = from.height;
      top.value = target + (reduceMotion ? 0 : 24);
    }
    move(hx, hole.x);
    move(hy, hole.y);
    move(hw, hole.width);
    move(hh, hole.height);
    move(top, target);
    scrim.value = withTiming(step === "done" ? 0.55 : 1, FADE);
  }, [hole, size, panelHeight, step, holes, reduceMotion, hx, hy, hw, hh, top, scrim]);

  const ready = !!hole && !!panelHeight;
  useEffect(() => {
    shown.value = withTiming(ready && !hidden ? 1 : 0, FADE);
  }, [ready, hidden, shown]);

  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  // Outer rectangle, then the rounded hole; even-odd fill leaves the hole clear.
  const holeProps = useAnimatedProps(() => {
    const x = hx.value;
    const y = hy.value;
    const w = hw.value;
    const h = hh.value;
    const r = Math.max(0, Math.min(RADIUS, w / 2, h / 2));
    return {
      d:
        `M0 0H${width}V${height}H0Z` +
        `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
        `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`,
    };
  });

  const layerStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const rimStyle = useAnimatedStyle(() => ({ left: hx.value, top: hy.value, width: hw.value, height: hh.value }));
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: top.value }] }));

  // A slow breath on the rim, so the control reads as the thing to tap.
  const breath = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || step === "done") {
      breath.value = withTiming(0, FADE);
      return;
    }
    breath.value = withRepeat(withSequence(withTiming(1, { duration: 900 }), withTiming(0, { duration: 900 })), -1);
  }, [breath, reduceMotion, step]);
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + breath.value * 0.45,
    transform: [{ scale: 1 + breath.value * 0.04 }],
  }));

  // Touch blockers around the hole, following it.
  const above = useAnimatedStyle(() => ({ top: 0, left: 0, right: 0, height: Math.max(0, hy.value) }));
  const below = useAnimatedStyle(() => ({ top: hy.value + hh.value, left: 0, right: 0, bottom: 0 }));
  const leftSide = useAnimatedStyle(() => ({ top: hy.value, height: hh.value, left: 0, width: Math.max(0, hx.value) }));
  const rightSide = useAnimatedStyle(() => ({ top: hy.value, height: hh.value, left: hx.value + hw.value, right: 0 }));

  // The last step and the moments before the first hole is placed take every touch.
  const blockAll = !ready || step === "done";

  return (
    <View ref={root} style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents={hidden ? "none" : "box-none"}>
      {size ? (
        <Animated.View style={[StyleSheet.absoluteFill, layerStyle]} pointerEvents="box-none">
          <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]} pointerEvents="none">
            <Svg width={width} height={height}>
              <AnimatedPath animatedProps={holeProps} fill={palette.scrim} fillRule="evenodd" />
            </Svg>
          </Animated.View>
          {step === "done" ? null : (
            <Animated.View style={[styles.rimBox, rimStyle]} pointerEvents="none">
              <Animated.View style={[styles.halo, haloStyle]} />
              <View style={styles.rim} />
            </Animated.View>
          )}

          {blockAll ? (
            <Blocker style={StyleSheet.absoluteFill} />
          ) : (
            <>
              <Blocker style={above} />
              <Blocker style={below} />
              <Blocker style={leftSide} />
              <Blocker style={rightSide} />
            </>
          )}

          <Animated.View
            style={[styles.panelBox, panelStyle]}
            onLayout={(event) => setPanelHeight(Math.round(event.nativeEvent.layout.height))}
          >
            <CoachPanel palette={palette} step={step} steps={steps} onNext={step === "done" ? onFinish : onNext} />
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Blocker({ style }: { style: ComponentProps<typeof Animated.View>["style"] }) {
  return <Animated.View style={[styles.blocker, style]} onStartShouldSetResponder={() => true} />;
}

// The tour's one panel: a title, one line, the dots and the button. Only the words change between steps,
// with a quick cross-fade.
function CoachPanel({ palette, step, steps, onNext }: { palette: Palette; step: TourStep; steps: TourStep[]; onNext: () => void }) {
  const [shownStep, setShownStep] = useState(step);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const words = useSharedValue(1);

  useEffect(() => {
    if (step === shownStep) return;
    words.value = withTiming(0, TEXT_OUT, (finished) => {
      if (finished) scheduleOnRN(setShownStep, step);
    });
  }, [step, shownStep, words]);
  useEffect(() => {
    words.value = withTiming(1, TEXT_IN);
  }, [shownStep, words]);
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: (1 - words.value) * 4 }] }));

  const copy = TOUR_COPY[shownStep];
  const pointed: TourStep[] = steps.filter((s) => s !== "done");
  const index = pointed.indexOf(step);
  const last = step === "done";

  return (
    <View
      style={[styles.panel, glassShadow, { backgroundColor: palette.card }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((old) => (old?.width === width && old.height === height ? old : { width, height }));
      }}
      accessibilityLiveRegion="polite"
    >
      {box ? <Glass palette={palette} width={box.width} height={box.height} radius={PANEL_RADIUS} /> : null}
      <Animated.View style={wordsStyle}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t(copy.title)}
        </Text>
        <Text style={[styles.text, { color: palette.muted }]}>{t(copy.text)}</Text>
      </Animated.View>
      <View style={styles.footer}>
        {last ? <View /> : <Dots palette={palette} index={index} total={pointed.length} />}
        <Pressable
          onPress={onNext}
          accessibilityRole="button"
          hitSlop={10}
          style={({ pressed }) => [styles.button, { backgroundColor: palette.ink }, pressed && { opacity: 0.75 }]}
        >
          <Text style={[styles.buttonText, { color: palette.card }]}>{last ? t("Start reading") : t("Next")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Where the reader is: the current step is a longer pill that grows into place.
function Dots({ palette, index, total }: { palette: Palette; index: number; total: number }) {
  return (
    <View style={styles.dots} accessibilityLabel={t("Step {n} of {total}", { n: index + 1, total })}>
      {Array.from({ length: total }, (_, i) => (
        <Dot key={i} palette={palette} on={i === index} />
      ))}
    </View>
  );
}

function Dot({ palette, on }: { palette: Palette; on: boolean }) {
  const grow = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    grow.value = withTiming(on ? 1 : 0, FADE);
  }, [on, grow]);
  const style = useAnimatedStyle(() => ({ width: 6 + grow.value * 12, opacity: 0.35 + grow.value * 0.65 }));
  return <Animated.View style={[styles.dot, { backgroundColor: palette.ink }, style]} />;
}

// A frosted pill button, for Skip in the tour's header.
export function GlassPill({ palette, label, onPress, accessibilityLabel }: { palette: Palette; label: string; onPress: () => void; accessibilityLabel?: string }) {
  const [width, setWidth] = useState(0);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={8}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={({ pressed }) => [styles.pill, glassShadow, pressed && { opacity: 0.6 }]}
    >
      {width ? <Glass palette={palette} width={width} height={PILL_HEIGHT} radius={PILL_HEIGHT / 2} /> : null}
      <Text style={[styles.pillText, { color: palette.ink }]}>{label}</Text>
    </Pressable>
  );
}

const PILL_HEIGHT = 34;

const styles = StyleSheet.create({
  blocker: { position: "absolute", backgroundColor: "rgba(0,0,0,0.01)" },
  rimBox: { position: "absolute" },
  rim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: RADIUS, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.9)" },
  halo: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, margin: -4, borderRadius: RADIUS + 4, borderWidth: 5, borderColor: "rgba(255,255,255,0.22)" },
  panelBox: { position: "absolute", top: 0, left: SIDE, right: SIDE },
  panel: { borderRadius: PANEL_RADIUS, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: 16 },
  title: { fontFamily: fonts.headline, fontSize: 21, lineHeight: 26, letterSpacing: -0.3, includeFontPadding: false },
  text: { ...sans.regular, fontSize: 15, lineHeight: 21, marginTop: 6 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 },
  dots: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { height: 6, borderRadius: 3 },
  button: { height: 40, paddingHorizontal: 20, borderRadius: 20, justifyContent: "center" },
  buttonText: { ...sans.semibold, fontSize: 14, includeFontPadding: false },
  pill: { height: PILL_HEIGHT, paddingHorizontal: 16, borderRadius: PILL_HEIGHT / 2, justifyContent: "center" },
  pillText: { ...sans.semibold, fontSize: 14, includeFontPadding: false },
});
