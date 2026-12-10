# Mobile

A minimal Expo iOS/Android app generated with Create Expo App's `blank-typescript` template, without routing.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Copy `.env.example` to `.env` in this directory and set your `IOS_BUNDLE_IDENTIFIER` and `ANDROID_PACKAGE`.
3. From the repository root, run `pnpm --filter @tstack/mobile android` for a connected Android device/emulator, or `pnpm --filter @tstack/mobile ios --device` and choose an iOS simulator.
4. For an already-installed development build, restart Metro with `pnpm --filter @tstack/mobile dev`.

Android requires [Android Studio, the SDK and a supported JDK](https://docs.expo.dev/workflow/android-studio-emulator/). iOS requires macOS, Xcode and CocoaPods. Local simulator builds do not require an Expo account or signing setup.

## Customize

- Edit `App.tsx` for the screen and `assets/` for icons.
- Edit `app.json` for Expo defaults and `app.config.ts` for app identity, environment inputs and plugins. Native config changes require rebuilding.
- Regenerate ignored `ios/` and `android/` projects with `pnpm --filter @tstack/mobile prebuild --clean` from the root. This deletes generated native files; do not edit them directly.
- Integrate the real Orval HTTP SDK when available, with an explicit public API URL; TanStack Query is optional. Android emulators reach the host at `10.0.2.2`, iOS simulators at the Mac's `localhost`; physical devices need a reachable LAN/HTTPS address. Public Expo variables are bundled into the app, so never put server secrets in them.

## Quality checks

- `pnpm lint`, `pnpm format:check` and `pnpm typecheck` include this app; TypeScript inherits root strict settings without DOM types.
- `pnpm --filter @tstack/mobile exec expo install --check` checks Expo dependency compatibility.
- `pnpm dlx expo-doctor@1.21.9 apps/mobile` checks project configuration.
- `pnpm --filter @tstack/mobile export:android` and `pnpm --filter @tstack/mobile export:ios` write JavaScript bundles to `dist/`.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy).

Exports do not compile native code. Run both development builds using the local commands above and verify the centered `Open up App.tsx to start working on your app!` text without a navigation header or error overlay. Expo Go and web previews do not replace native checks; native/cloud builds stay outside root quality tasks.

## Deployment

`eas.json` defines development, iOS simulator and production builds. Run EAS commands from `apps/mobile`.

**Get separate authorization before remote project creation/linking, signing setup or builds.**

1. Choose the Expo account/project, then run `pnpm dlx eas-cli@28.2.0 login` and `pnpm dlx eas-cli@28.2.0 project:init`.
2. Set `EXPO_OWNER` and `EAS_PROJECT_ID` in `.env`. Supply these values and the app identifiers in the selected EAS build environment too. Configure signing credentials for device builds; signed iOS builds require Apple Developer membership.

| Action                       | Command from this directory                                                    |
| ---------------------------- | ------------------------------------------------------------------------------ |
| Android development build    | `pnpm dlx eas-cli@28.2.0 build --platform android --profile development`       |
| iOS simulator build          | `pnpm dlx eas-cli@28.2.0 build --platform ios --profile development-simulator` |
| iOS device development build | `pnpm dlx eas-cli@28.2.0 build --platform ios --profile development`           |
| Production builds            | `pnpm dlx eas-cli@28.2.0 build --platform all --profile production`            |

Install the development artifact, then start Metro with `pnpm dev` here. Production builds do not publish to stores; Submit and OTA are not configured.
