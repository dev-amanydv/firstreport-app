import { Easing } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { Tabs } from "expo-router";
import { BottomNav } from "../../src/components/BottomNav";
import { TabSwipe } from "../../src/components/TabSwipe";
import { usePalette } from "../../src/theme/useTheme";

// Home is the first screen, though it sits in the middle of the bar.
export const unstable_settings = { initialRouteName: "index" };

// Matches the sheets' opening curve.
const SWITCH = { animation: "timing", config: { duration: 220, easing: Easing.out(Easing.cubic) } } as const;

export default function TabsLayout() {
  const palette = usePalette();
  const reduceMotion = useReducedMotion();
  return (
    <Tabs
      tabBar={(props) => <BottomNav {...props} />}
      // Swiping sideways moves between the tabs; the switch slides in the swipe's direction.
      screenLayout={({ navigation, route, children }) => (
        <TabSwipe navigation={navigation} route={route}>
          {children}
        </TabSwipe>
      )}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.canvas },
        animation: reduceMotion ? "fade" : "shift",
        transitionSpec: SWITCH,
      }}
    >
      <Tabs.Screen name="explore" options={{ title: "Explore" }} />
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="account" options={{ title: "Account" }} />
    </Tabs>
  );
}
