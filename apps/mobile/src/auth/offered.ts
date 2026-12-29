import { Platform } from "react-native";

// Whether signed-out readers are offered an account. Not on iPhone: Google is the only provider, and Apple's
// guideline 4.8 then also asks for a login that can hide the reader's email. Turn it on there together with
// Sign in with Apple. A session already on the phone keeps working, with Sign out and Delete account.
export const signInOffered = Platform.OS !== "ios";
