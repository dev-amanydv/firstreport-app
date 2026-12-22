import { createRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View, type HostInstance, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useAppConfig, useTourData } from "../src/api/client";
import { Card } from "../src/components/Card";
import { Skeleton } from "../src/components/Feed";
import { GlassPill, TourOverlay } from "../src/components/TourOverlay";
import { finishes, nextStep, tourSteps, type TourEvent, type TourStep } from "../src/lib/tour";
import { useAnyOverlayOpen } from "../src/overlays";
import { showToast } from "../src/toast";
import { markTourDone, TourContext, type TourHooks } from "../src/tour";
import { fonts, metrics } from "../src/theme/tokens";
import { usePalette } from "../src/theme/useTheme";
import { t } from "../src/lib/i18n";
import { Text } from "../src/components/Text";

// After saving, the bookmark's pop plays out before the tour moves on.
const SAVE_SETTLE_MS = 450;

// The onboarding tour: a real card from a developing Story, with Timeline, Story so far and the bookmark
// pointed out in turn. The reader can use the real control or press Next; Skip is always in the header.
export default function TourScreen() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const config = useAppConfig();
  const tour = useTourData();
  const card = tour.data?.card ?? null;

  const steps = useMemo(() => tourSteps(card?.story?.eventCount ?? 1), [card?.story?.eventCount]);
  const [step, setStep] = useState<TourStep>(steps[0]!);
  useEffect(() => setStep(steps[0]!), [steps]);
  const stepRef = useRef(step);
  stepRef.current = step;

  const next = useCallback(() => setStep((current) => nextStep(steps, current)), [steps]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  const onEvent = useCallback(
    (event: TourEvent) => {
      if (!finishes(event, stepRef.current)) return;
      if (event !== "saveToggled") return next();
      saveTimer.current ??= setTimeout(() => {
        saveTimer.current = null;
        next();
      }, SAVE_SETTLE_MS);
    },
    [next],
  );

  const hooks = useMemo<TourHooks>(() => ({ targets: { history: createRef(), summary: createRef(), save: createRef() }, onEvent }), [onEvent]);
  const cardRef = useRef<HostInstance>(null);
  // Hidden while a sheet or the share flow is open over the card.
  const covered = useAnyOverlayOpen();

  // Once the card is on screen the tour counts as seen, however it ends; Account can replay it.
  useEffect(() => {
    if (card) markTourDone();
  }, [card]);

  // Nothing to show (no qualifying Story, or offline with nothing cached): say so and go back.
  const unavailable = !tour.isPending && !card;
  useEffect(() => {
    if (!unavailable) return;
    showToast({ message: t("The tour isn't available right now") });
    router.back();
  }, [unavailable]);

  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
  };

  const close = useCallback(() => router.back(), []);

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + metrics.navGap, backgroundColor: palette.feedCanvas }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]} accessibilityRole="header">
          {t("Quick tour")}
        </Text>
        <GlassPill palette={palette} label={t("Skip")} accessibilityLabel={t("Skip the tour")} onPress={close} />
      </View>
      <View style={styles.body} onLayout={onLayout}>
        {!size ? null : !card ? (
          <View style={styles.page}>
            <Skeleton palette={palette} height={size.height} />
          </View>
        ) : (
          <TourContext.Provider value={hooks}>
            <View ref={cardRef} style={styles.page} collapsable={false}>
              <Card
                card={card}
                palette={palette}
                width={size.width - metrics.cardInset * 2}
                height={size.height}
                      active
                showAiLabel={config.data?.showAiLabel ?? false}
              />
            </View>
          </TourContext.Provider>
        )}
      </View>
      {card ? (
        <TourOverlay
          palette={palette}
          step={step}
          steps={steps}
          targets={hooks.targets}
          card={cardRef}
          hidden={covered}
          onNext={next}
          onFinish={close}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { height: metrics.stripHeight, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  title: { fontFamily: fonts.headline, fontSize: 22, letterSpacing: -0.33 },
  body: { flex: 1 },
  page: { flex: 1, paddingHorizontal: metrics.cardInset },
});
