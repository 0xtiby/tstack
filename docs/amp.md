# Optional Amp setup

## Verify Web in a Linux orb

1. From the repository root, run `amp orb services ensure`. The Web service prepares the pinned tools, installs the frozen workspace and builds the SDK. The local Worker uses the Web portal for consent, device approval and deletion links. No `.env`, cloud credentials, tunnel or Mac satellite are needed.
2. Open `/account` on the **TStack Expo Web** portal. Enter a test email and choose **Continue with email code**. Read the latest simulated message under `apps/api/.alchemy/mail/` privately. Paste all six digits. Expect your email after sign-in and after refreshing. Sign out and check that Back cannot show it again.
3. Visit `/health` without signing in. Expect **API status: ok**. Metro forwards the app's requests to the loopback Worker on port 8787.

If a cold install exceeds the readiness timeout, check `amp orb service logs api` and rerun `amp orb services ensure` after setup finishes. Use `amp orb service restart api` to rebuild the Worker after API changes.

## Verify iOS on a Mac satellite

1. Run `amp orb services ensure` in the Linux orb. For native checks only, start `mac_sidecar` with `image: "macos-27"` and `forward_ports: ["8787"]`. The simulator reaches the orb Worker through the Mac's loopback port. Metro runs on the Mac.
2. From the mirrored repository root in `mac_shell`, prepare the pinned tools, workspace and SDK. Expect `{"status":"ok"}` and choose an available iPhone UDID.

   ```sh
   xcodebuild -version && pod --version
   scripts/orb-setup.sh
   curl -fsS http://localhost:8787/health
   xcrun simctl list devices available
   ```

3. Replace `YOUR_UDID` and run this block in one Mac shell. The local debug build needs neither EAS nor distribution signing.

   ```sh
   udid=YOUR_UDID
   export PATH="$PWD/.amp/tools/node_modules/.bin:$PATH"
   export EXPO_PUBLIC_API_URL=http://localhost:8787 IOS_BUNDLE_IDENTIFIER=com.tstack.preview
   xcrun simctl bootstatus "$udid" -b
   pnpm --filter @tstack/app exec expo start --dev-client --offline --port 8081 >/tmp/metro.log 2>&1 &
   CI=1 pnpm --filter @tstack/app exec expo run:ios --device "$udid" --no-bundler
   ```

   If the simulator cannot reach Metro at Expo's automatic address (for example, `10.0.0.2`), run `curl -fsS http://localhost:8081/status` on the Mac. If it returns `packager-status:running`, reopen the development build using loopback:

   ```sh
   xcrun simctl openurl "$udid" 'exp+tstack-mobile://?__expo_url=http%3A%2F%2Flocalhost%3A8081&__expo_disable_fab=1&__expo_disable_auto_launch=1&__expo_disable_onboarding=1'
   ```

4. Sign in with the simulated code as above. Relaunch the app and check that **My account** shows your email without another code. Tap **Check API health** on Home and expect **API status: ok**. If Expo cannot open the Simulator window after installation, check `/tmp/metro.log` for `iOS Bundled`. Use [AXe](https://github.com/cameroncooke/AXe/releases/tag/v2.3.0) on the Mac to tap without a window:

   ```sh
   axe tap --udid "$udid" --label 'Check API health'
   axe describe-ui --udid "$udid" | grep 'API status: ok'
   xcrun simctl io "$udid" screenshot /tmp/health.png
   axe tap --udid "$udid" --label 'Back to Home'
   ```

5. On Home, change `home.title` in `apps/app/src/i18n/en.ts` in the orb. Run `mac_sidecar` with `action: "sync"` and check the new heading in the simulator or a fresh screenshot. Undo the edit, sync again and stop the satellite when finished.
