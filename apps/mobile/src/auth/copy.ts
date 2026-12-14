// Words for the sign-in box, the Account screen and Saved stories. Saved stories exist (on the phone for
// everyone, on the account once signed in); personalised news is not built, so it is only promised early.
export const COPY = {
  // The sign-in sheet leads with what the reader would keep: their own saved stories, counted.
  headline: (saved: number) =>
    saved === 0 ? "Take your stories with you" : saved === 1 ? "Keep your saved story" : `Keep your ${saved} saved stories`,
  lead: (saved: number) =>
    saved === 0
      ? "A free account, with Google. Reading stays free either way."
      : `Sign in to keep ${saved === 1 ? "it safe and open it" : "them safe and open them"} on any phone. Reading stays free either way.`,
  // With nothing saved yet: the one real benefit, and the one that is only promised.
  benefits: [
    { title: "Saved stories on every phone", body: "Tap the bookmark on any card to keep it.", soon: false },
    { title: "News picked for you", body: "First in line when it's ready.", soon: true },
  ],
  more: (count: number) => `+${count} more`,
  savedOn: (day: string) => `Saved ${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day}`,
  button: "Continue with Google",
  notNow: "Not now",
  welcome: (firstName: string | null) => (firstName ? `You're in, ${firstName}` : "You're in"),
  welcomeBody: (saved: number) =>
    saved === 0
      ? "Stories you save now stay with your account."
      : `Your ${saved === 1 ? "saved story is" : `${saved} saved stories are`} now on your account.`,
  account: {
    signedOutTitle: "Not signed in",
    signedOutBody: "Log in to keep saved stories on every phone and be first to get news picked for you.",
    logIn: "Log in",
    signUp: "Sign up",
    viaGoogle: "Continues with your Google account",
    soon: "Soon",
  },
  profile: {
    edit: "Edit profile",
    title: "Edit profile",
    cancel: "Cancel",
    save: "Save",
    changePhoto: "Change photo",
    photoSheet: "Profile photo",
    takePhoto: "Take photo",
    choosePhoto: "Choose from library",
    googlePhoto: "Use Google photo",
    removePhoto: "Remove photo",
    nameLabel: "Name",
    namePlaceholder: "Your name",
    useGoogleName: (name: string) => `Use your Google name, ${name}`,
    emailLabel: "Email",
    emailNote: "From your Google account. Change it with Google.",
    footnote: "Your name and photo show only on your account for now.",
    saved: "Profile updated",
    saveFailed: "Couldn't save. Check your connection and try again.",
    photoFailed: "Couldn't use that photo. Try another one.",
    discardTitle: "Discard changes?",
    discardBody: "Your new name and photo won't be saved.",
    keepEditing: "Keep editing",
    discard: "Discard",
    cameraDeniedTitle: "Allow camera access",
    cameraDeniedBody: "To take a profile photo, let FirstReport use the camera in Settings.",
    openSettings: "Open Settings",
    notNow: "Not now",
  },
  saved: {
    emptyTitle: "No saved stories yet",
    emptyBody: "Tap the bookmark on any card to keep it here.",
    phoneOnly: "Saved on this phone only. Log in to keep them on every phone.",
    holdToRemove: "press and hold to remove",
    removeTitle: "Remove from saved?",
    remove: "Remove",
  },
  errors: {
    "not-configured": "Sign-in isn't set up yet.",
    "no-play-services": "Sign-in needs Google Play services on this phone.",
    failed: "Couldn't sign in. Please try again.",
  },
};

// Served by the API (apps/api/src/legal), so they live wherever EXPO_PUBLIC_API_BASE_URL points.
const SITE = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const LEGAL = { termsUrl: `${SITE}/terms`, privacyUrl: `${SITE}/privacy` };
