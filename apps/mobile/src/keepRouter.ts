import { useEffect } from "react";
import { router, useNavigationContainerRef, useRouter } from "expo-router";

// Works around an expo-router bug (fixed in 58.1.2; delete this file on that upgrade). When Android rebuilds the
// app's screen while the app is alive (a new display or font size, Back on Android 11 and older, then reopening),
// the new root mounts first and the old one, unmounting after it, unplugs the shared `router`: the next
// router.push crashed the app. The two can run in any order, so the newest root plugs itself back in both when it
// mounts and when an older one has gone (an effect's cleanup runs after expo-router's own).
type Root = { actions: ReturnType<typeof useRouter>; container: ReturnType<typeof useNavigationContainerRef>["current"] };
const roots: Root[] = [];

function plugInNewest(containerRef: ReturnType<typeof useNavigationContainerRef>) {
  const newest = roots.at(-1);
  if (!newest) return;
  Object.assign(router, newest.actions);
  containerRef.current ??= newest.container;
}

export function useKeepRouter() {
  const actions = useRouter();
  const containerRef = useNavigationContainerRef();
  useEffect(() => {
    const root: Root = { actions, container: containerRef.current };
    roots.push(root);
    plugInNewest(containerRef);
    return () => {
      roots.splice(roots.indexOf(root), 1);
      plugInNewest(containerRef);
    };
  }, [actions, containerRef]);
}
