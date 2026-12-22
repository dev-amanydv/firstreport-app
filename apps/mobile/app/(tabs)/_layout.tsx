import { TopTabs } from "expo-router/js-top-tabs";
import { BottomNav } from "../../src/components/BottomNav";
import { useKeyboardVisible } from "../../src/keyboard";
import { useAnyOverlayOpen } from "../../src/overlays";
import { usePalette } from "../../src/theme/useTheme";
import { t } from "../../src/lib/i18n";

// Home is the first screen, though it sits in the middle of the bar.
// Back from Explore or You returns to it.
export const unstable_settings = { anchor: "index" };

// Explore, Today and You sit side by side in a native pager (react-native-tab-view over pager-view), so a
// sideways drag pulls the next screen in under the finger, page by page, like the feed does vertically.
// The bar sits at the bottom. Swiping is off while a sheet is open or the keyboard is up.
export default function TabsLayout() {
  const palette = usePalette();
  const overlayOpen = useAnyOverlayOpen();
  const keyboard = useKeyboardVisible();
  return (
    <TopTabs
      tabBarPosition="bottom"
      backBehavior="initialRoute"
      tabBar={(props) => <BottomNav {...props} />}
      keyboardDismissMode="none"
      overScrollMode="never"
      screenOptions={{
        swipeEnabled: !overlayOpen && !keyboard,
        sceneStyle: { backgroundColor: palette.canvas },
      }}
    >
      <TopTabs.Screen name="explore" options={{ title: t("Explore") }} />
      <TopTabs.Screen name="index" options={{ title: t("Home") }} />
      <TopTabs.Screen name="account" options={{ title: t("Account") }} />
    </TopTabs>
  );
}
