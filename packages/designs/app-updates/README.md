# App updates: telling readers a new version is out

Designed and built 2026-12-28. Code: `apps/mobile/src/appUpdate.ts`, `src/lib/appUpdate.ts`, `src/components/Update*.tsx`; server: `/admin/updates`, `updates` in `/v1/config`.

## What the industry does

- **Three levels, by how much the update matters.** Google maps minor changes to no prompt, useful ones to an optional ("flexible") update, and critical fixes to a blocking ("immediate") one. [Android: in-app updates](https://developer.android.com/guide/playcore/in-app-updates/kotlin-java)
- **Ask rarely, and take no for an answer.** Google asks developers not to tire people with requests, and to let them carry on and ask again later. It gives no numbers.
- **Say what changed.** A calm, specific headline, "Update" and "Not now", never a vague "Continue". [AppMaster](https://appmaster.io/blog/in-app-update-prompt-design-native-apps)
- **Block only for security, data loss or a broken server contract,** and never because the check itself failed.
- Both stores update most phones by themselves, so the notice is for the rest.

## What we show

| Level | When | What |
| :---- | :---- | :---- |
| Quiet | a newer version is announced | a dot on the You tab until that tab is opened; an "Update available" panel at the top of Account until the phone is updated |
| Sheet | after 4 cards in a visit, resting on a card | "FirstReport 1.1.0 is ready", what is new and what is fixed, Update, Not now |
| Required | the phone is below the oldest version allowed | a full screen with one button |

- The sheet opens at most twice per version, 7 days apart, never in a visit where another sheet has opened, never over an ad, another sheet or another screen. The sign-in schedule is unchanged and goes first; the notifications ask waits for another visit.
- Required waits for driving mode, the quiz or an open sheet to close, and never appears offline or when the server sends something odd.
- The dot is ink, not the accent: the accent means "where you are" or breaking news.
- Update opens the store page. The store does the download.

## Left out

- **Google Play's own in-app update flow** (download without leaving the app). It works only for apps installed from Play, so it cannot be tested until the Play listing exists.
- **A push about updates.** Notifications promise news, a quiz and a streak, nothing else.
