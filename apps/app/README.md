# Universal app

Expo Router keeps `/health` public on iOS, Android and Web. Put private routes under `src/app/(private)` to restore the session before rendering the requested screen. The app never navigates to a caller-supplied return URL. `@/` resolves to `src/`.

Feature structure and SDK usage follow the [universal app coding standards](../../docs/coding-standards.md#universal-app).

Optional: see [Amp setup](../../docs/amp.md) for Web and iOS simulator checks.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Copy `.env.example` to `.env` in this directory. Set `EXPO_PUBLIC_API_URL` to a reachable API base URL (without `/health`, a query or a fragment). Native builds also need `IOS_BUNDLE_IDENTIFIER` or `ANDROID_PACKAGE`.
3. From the repository root, build the generated SDK with `pnpm --filter @tstack/sdk build`, then start the API with `pnpm --filter @tstack/api dev`.
4. Run `pnpm --filter @tstack/app web` for Metro Web. For cross-origin requests, include the exact Web origin in the API's `CORS_ALLOWED_ORIGINS` JSON array.
5. Run `pnpm --filter @tstack/app android` for a connected Android device/emulator, or `pnpm --filter @tstack/app ios` for an iOS simulator. Use `pnpm --filter @tstack/app ios --device` to select a device.
6. For an already-installed development build, restart Metro with `pnpm --filter @tstack/app dev`.

Android requires [Android Studio, the SDK and a supported JDK](https://docs.expo.dev/workflow/android-studio-emulator/). iOS requires macOS, Xcode and CocoaPods. Local simulator builds do not require an Expo account or signing setup.

Use the API port printed by Alchemy: Android emulators reach the host at `10.0.2.2`; iOS simulators on the API's Mac host can use `localhost`. For example, if the API listens on port 3000, use `http://10.0.2.2:3000` on an Android emulator. Physical devices need a reachable LAN/HTTPS address. Prefer HTTPS for device builds; native platform network policies can reject cleartext HTTP. Do not globally weaken those policies to make a preview pass.

Expo inlines public variables into the JavaScript bundle: never put secrets in `EXPO_PUBLIC_API_URL`. After changing it, restart Metro and reload the app; distributed builds need a new bundle with the updated value. Supply it in the selected EAS build environment for remote builds.

Regenerate ignored `ios/` and `android/` projects with `pnpm --filter @tstack/app native:prebuild --clean` from the root. This deletes generated native files; do not edit them directly. Keep the `native:` prefix so pnpm does not run this command automatically before `build`.

## Sign in with Apple on iOS

1. Follow the [Apple and private relay setup](../api/README.md#native-apple-sign-in). Set the same `IOS_BUNDLE_IDENTIFIER` in `apps/app/.env` and on the API.
2. Set `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED=true` before prebuild and when starting Metro. Regenerate the iOS project and rebuild the app after changing this flag. Use your own build, since Expo Go has a different bundle ID.
3. Open `/account` while signed out. On supported iPhones, **Continue with Apple** appears before email. Cancel and check that you can still use a code or password. Retry with Apple and check that the account screen opens.

## Sign in with Apple in a browser

1. Complete the [API browser setup](../api/README.md#apple-browser-sign-in), then set `EXPO_PUBLIC_APPLE_BROWSER_ENABLED=true` and rebuild. Leave it unset to hide the browser option.
2. Rebuild the Android app with the project scheme and `expo-web-browser`. Expo Go cannot handle the app-specific return URL.
3. Use Hide My Email on iOS, change the profile name and sign out. Open `/sessions` on Android and then Web. Choose **Continue with Apple** with the same Apple account. Check the original sessions and profile name. Cancel a second attempt and check that email still works.

## Test on a phone with Expo Go

Use [Expo Go for SDK 58](https://expo.dev/go?sdkVersion=58) on a phone and a workstation on the same trusted Wi-Fi network. Follow steps 1–3 above. Expo Go needs no native build or app identifiers.

1. Check your workstation's Wi-Fi address and the API port printed by Alchemy. The API listens on loopback by default. With `socat` installed, forward it in a separate terminal, replacing `192.168.1.42` with your Wi-Fi address and `1337` with the API port:

   ```sh
   socat TCP-LISTEN:3000,bind=192.168.1.42,reuseaddr,fork TCP:127.0.0.1:1337
   ```

2. Open `http://192.168.1.42:3000/health` in the phone browser. Expect `{"status":"ok"}`. Set `EXPO_PUBLIC_API_URL=http://192.168.1.42:3000` in `apps/app/.env` using the same address. On a phone, `localhost` points to the phone itself.
3. Run `pnpm --filter @tstack/app go` from the repository root in an interactive terminal. Check for **Using Expo Go** and a QR code. Allow the phone to reach both the forwarding port and Metro's printed port (normally 8081) through the workstation firewall.
4. Scan with Expo Go on Android or Camera on iOS. Choose **Expo Go** if the browser offers both clients. From Home, tap **Check API health**, expect **API status: ok**, then tap **Back to Home**. Stop Metro and `socat` with Ctrl+C when finished.

The [SDK 58 Expo Go manifest](https://github.com/expo/expo/blob/sdk-58/apps/expo-go/package.json) includes Router, Constants, Linking, Screens, Safe Area Context, SVG (for Lucide), Reanimated and Worklets. Use `pnpm --filter @tstack/app dev` with a development build for native code outside Expo Go or to test native configuration.

The terminal QR, Expo Go redirect and Android/iOS development bundles were checked locally. Scanning, LAN access and Home → Health still need a physical Android phone and iPhone. Test hardware features on the device that provides them.

## Google sign-in

Use one Google Web OAuth client per environment. Configure [email authentication](../api/README.md#local-email-sign-in) first.

Deploy matching API and app builds for mobile browser sign-in (Google and Android Apple). The system browser returns a single-use code, never a session cookie. The app has 60 seconds to exchange the code with its private verifier. If the app closes during sign-in, start again.

1. Set `GOOGLE_CLIENT_ID` to the Web client ID and `GOOGLE_CLIENT_SECRET` to its secret on the API only. Register `BETTER_AUTH_URL` followed by `/api/auth/callback/google` as the exact Google redirect URI. For example, use `http://localhost:1337/api/auth/callback/google` locally and the corresponding HTTPS API origin in each deployed environment.
2. Put the Web app origin first in `CORS_ALLOWED_ORIGINS`. Use the same site for Web and API so session cookies work. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to that environment's Web client ID and rebuild. Leave it unset to show only the email methods.
3. Set `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED=true` only in builds that offer native Apple sign-in. Google stays hidden on iOS unless Apple is available.
4. Rebuild with `pnpm --filter @tstack/app ios` or `pnpm --filter @tstack/app android`. Use an installed build rather than Expo Go to test the return URL. Cancel once, then sign in with a different account from the one open on Web. Verify that refreshing Web keeps its original account. Check linking from **Sign-in methods** too.

To test Web, sign in by email code, rename the profile, sign out and choose Google with the same verified Gmail or Google Workspace address. Check the name and account ID, then sign out and retry by email code. Cancel a Google prompt and check that the app still requires sign-in. Local Worker tests simulate Google and do not verify real client registration.

For other Google accounts, sign in by email first and choose **Sign-in methods → Link Google**. [Google may have verified a third-party address only at registration](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token), so the app requires an explicit link before accepting Google sign-in.

## Quality checks

- `pnpm lint`, `pnpm format:check` and `pnpm typecheck` include this app; TypeScript inherits root strict settings without DOM types.
- `pnpm --filter @tstack/app exec expo install --check` checks Expo dependency compatibility.
- `pnpm dlx expo-doctor@1.21.9 apps/app` checks project configuration.
- `pnpm build` includes all three exports. Turbo caches the outputs by the public variables in `turbo.json` and the production environment files.
- `pnpm --filter @tstack/app export:web` writes a single-page app to `dist/web/`. See [Preview the Web export](#preview-the-web-export).
- `pnpm --filter @tstack/app export:ios` and `pnpm --filter @tstack/app export:android` write JavaScript bundles to `dist/ios/` and `dist/android/`, respectively.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy).

Exports do not compile native code. Native Android validation remains open; JavaScript exports do not establish native correctness. Expo Go and web previews do not replace native checks; native/cloud builds stay outside root quality tasks.

## Preview the Web export

After building the SDK, run these commands from the repository root. Wrangler serves the production files locally without Cloudflare credentials or SSR.

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:39177 pnpm --filter @tstack/app export:web
pnpm --filter @tstack/app preview:web --port 8788
```

1. Leave port 39177 unused. Open `http://127.0.0.1:8788/health` directly and refresh. Both loads should show **API health** with **Unable to check API health**.
2. Open `/unknown` on the same origin. Expo Router should show **Not Found**.
3. For live data, allow `http://127.0.0.1:8788` in the API's CORS configuration and repeat the export with the reachable API URL.

## Web hosting

`alchemy.run.ts` builds only Web and serves `dist/web/` through Cloudflare Workers Static Assets. Both Alchemy and `wrangler.preview.jsonc` use `single-page-application` to serve `index.html` for unmatched navigations. Expo Router renders the Not Found screen with HTTP status 200.

Use separate Alchemy stages (`staging` and `production`) for `tstack-app-staging` and `tstack-app-production`. Supply each stage's public `EXPO_PUBLIC_API_URL` at export time. Never reuse a staging bundle in production. Web releases do not run EAS or change native builds. Remote plans, provisioning and deployments require separate authorization.

## Native deployment

`eas.json` defines development, iOS simulator and production builds. Run EAS commands from `apps/app`.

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
