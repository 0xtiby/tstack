# Mobile

A minimal Expo iOS/Android app with an API health screen, without routing.

## Health example

The health screen queries the API on mount and shows pending, success or a generic error. Automatic retries are disabled. Missing or invalid API URLs show configuration guidance instead.

Feature structure and SDK usage follow the [mobile coding standards](../../docs/coding-standards.md#mobile).

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Copy `.env.example` to `.env` in this directory. Set `IOS_BUNDLE_IDENTIFIER`, `ANDROID_PACKAGE` and `EXPO_PUBLIC_API_URL` to an API base URL reachable from your device (without `/health`, a query or a fragment).
3. From the repository root, build the generated SDK with `pnpm --filter @tstack/sdk build`, then start the API with `pnpm --filter @tstack/api dev`.
4. Run `pnpm --filter @tstack/mobile android` for a connected Android device/emulator, or `pnpm --filter @tstack/mobile ios` for an iOS simulator. Use `pnpm --filter @tstack/mobile ios --device` to select a device.
5. For an already-installed development build, restart Metro with `pnpm --filter @tstack/mobile dev`.

Android requires [Android Studio, the SDK and a supported JDK](https://docs.expo.dev/workflow/android-studio-emulator/). iOS requires macOS, Xcode and CocoaPods. Local simulator builds do not require an Expo account or signing setup.

Use the API port printed by Alchemy: Android emulators reach the host at `10.0.2.2`; iOS simulators on the API's Mac host can use `localhost`. For example, if the API listens on port 3000, use `http://10.0.2.2:3000` on an Android emulator. Physical devices need a reachable LAN/HTTPS address. Prefer HTTPS for device builds; native platform network policies can reject cleartext HTTP. Do not globally weaken those policies to make a preview pass.

Expo inlines public variables into the JavaScript bundle: never put secrets in `EXPO_PUBLIC_API_URL`. After changing it, restart Metro and reload the app; distributed builds need a new bundle with the updated value. Supply it in the selected EAS build environment for remote builds.

Regenerate ignored `ios/` and `android/` projects with `pnpm --filter @tstack/mobile prebuild --clean` from the root. This deletes generated native files; do not edit them directly.

## Quality checks

- `pnpm lint`, `pnpm format:check` and `pnpm typecheck` include this app; TypeScript inherits root strict settings without DOM types.
- `pnpm --filter @tstack/mobile exec expo install --check` checks Expo dependency compatibility.
- `pnpm dlx expo-doctor@1.21.9 apps/mobile` checks project configuration.
- `pnpm --filter @tstack/mobile export:android` and `pnpm --filter @tstack/mobile export:ios` write JavaScript bundles to `dist/`.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy).

Exports do not compile native code. Native Android validation remains open; JavaScript exports do not establish native correctness. On both development builds, verify missing/invalid URL guidance, the pending skeleton on a slow request, `API status: ok` with a reachable API, and the generic error with an unreachable API. Confirm there is no navigation header or error overlay. Expo Go and web previews do not replace native checks; native/cloud builds stay outside root quality tasks.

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
