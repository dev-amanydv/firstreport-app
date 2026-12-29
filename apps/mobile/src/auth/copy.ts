import { t } from "../lib/i18n";

// Words for the sign-in box, the Account screen and Saved stories. Saved stories exist (on the phone for
// everyone, on the account once signed in); personalised news is not built, so it is only promised early.
// Getters, so every read is in the language the reader has now.
export const COPY = {
  // The sign-in sheet leads with what the reader would keep: their own saved stories, counted.
  headline: (saved: number) =>
    saved === 0 ? t("Take your stories with you") : saved === 1 ? t("Keep your saved story") : t("Keep your {n} saved stories", { n: saved }),
  lead: (saved: number) =>
    saved === 0
      ? t("A free account, with Google. Reading stays free either way.")
      : saved === 1
        ? t("Sign in to keep it safe and open it on any phone. Reading stays free either way.")
        : t("Sign in to keep them safe and open them on any phone. Reading stays free either way."),
  // With nothing saved yet: the one real benefit, and the one that is only promised.
  get benefits() {
    return [
      { title: t("Saved stories on every phone"), body: t("Tap the bookmark on any card to keep it."), soon: false },
      { title: t("News picked for you"), body: t("First in line when it's ready."), soon: true },
    ];
  },
  more: (count: number) => t("+{n} more", { n: count }),
  savedOn: (day: string) => t("Saved {day}", { day: day === t("Today") || day === t("Yesterday") ? day.toLowerCase() : day }),
  get button() {    return t("Continue with Google");  },
  get notNow() {    return t("Not now");  },
  welcome: (firstName: string | null) => (firstName ? t("You're in, {name}", { name: firstName }) : t("You're in")),
  welcomeBody: (saved: number) =>
    saved === 0
      ? t("Stories you save now stay with your account.")
      : saved === 1
        ? t("Your saved story is now on your account.")
        : t("Your {n} saved stories are now on your account.", { n: saved }),
  account: {
    get signedOutTitle() {      return t("Not signed in");    },
    get signedOutBody() {      return t("Log in to keep saved stories on every phone and be first to get news picked for you.");    },
    get logIn() {      return t("Log in");    },
    get signUp() {      return t("Sign up");    },
    get viaGoogle() {      return t("Continues with your Google account");    },
    get soon() {      return t("Soon");    },
  },
  profile: {
    get edit() {      return t("Edit profile");    },
    get title() {      return t("Edit profile");    },
    get cancel() {      return t("Cancel");    },
    get save() {      return t("Save");    },
    get changePhoto() {      return t("Change photo");    },
    get photoSheet() {      return t("Profile photo");    },
    get takePhoto() {      return t("Take photo");    },
    get choosePhoto() {      return t("Choose from library");    },
    get googlePhoto() {      return t("Use Google photo");    },
    get removePhoto() {      return t("Remove photo");    },
    get nameLabel() {      return t("Name");    },
    get namePlaceholder() {      return t("Your name");    },
    useGoogleName: (name: string) => t("Use your Google name, {name}", { name }),
    get emailLabel() {      return t("Email");    },
    get emailNote() {      return t("From your Google account. Change it with Google.");    },
    get footnote() {      return t("Your name and photo show only on your account for now.");    },
    get saved() {      return t("Profile updated");    },
    get saveFailed() {      return t("Couldn't save. Check your connection and try again.");    },
    get photoFailed() {      return t("Couldn't use that photo. Try another one.");    },
    get discardTitle() {      return t("Discard changes?");    },
    get discardBody() {      return t("Your new name and photo won't be saved.");    },
    get keepEditing() {      return t("Keep editing");    },
    get discard() {      return t("Discard");    },
    get cameraDeniedTitle() {      return t("Allow camera access");    },
    get cameraDeniedBody() {      return t("To take a profile photo, let FirstReport use the camera in Settings.");    },
    get openSettings() {      return t("Open Settings");    },
    get notNow() {      return t("Not now");    },
  },
  saved: {
    get emptyTitle() {      return t("No saved stories yet");    },
    get emptyBody() {      return t("Tap the bookmark on any card to keep it here.");    },
    get phoneOnly() {      return t("Saved on this phone only. Log in to keep them on every phone.");    },
    get phoneOnlyNoSignIn() {      return t("Saved on this phone only.");    },
    get holdToRemove() {      return t("press and hold to remove");    },
    get removeTitle() {      return t("Remove from saved?");    },
    get remove() {      return t("Remove");    },
  },
  errors: {
    get "not-configured"() {      return t("Sign-in isn't set up yet.");    },
    get "no-play-services"() {      return t("Sign-in needs Google Play services on this phone.");    },
    get failed() {      return t("Couldn't sign in. Please try again.");    },
  },
};

// Served by the API (apps/api/src/legal), so they live wherever EXPO_PUBLIC_API_BASE_URL points.
const SITE = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const LEGAL = { termsUrl: `${SITE}/terms`, privacyUrl: `${SITE}/privacy`, contactUrl: `${SITE}/contact` };
