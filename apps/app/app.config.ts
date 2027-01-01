import type { ConfigContext, ExpoConfig } from "expo/config";
import product from "../../package.json";

const apple = process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === "true";
const googleIosId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const plugins: ExpoConfig["plugins"] = [
  "expo-dev-client",
  "expo-router",
  "expo-secure-store",
  apple ? "expo-apple-authentication" : "./plugins/without-apple-sign-in.mjs",
];
if (googleIosId) {
  plugins.push([
    "react-native-nitro-google-signin",
    {
      iosUrlScheme: googleIosId.split(".").reverse().join("."),
    },
  ]);
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: product.displayName,
  slug: `${product.name}-mobile`,
  version: "0.0.0",
  platforms: ["ios", "android", "web"],
  scheme: product.scheme,
  plugins,
  experiments: { typedRoutes: true },
  ios: {
    ...config.ios,
    usesAppleSignIn: apple,
    ...(process.env.IOS_BUNDLE_IDENTIFIER && {
      bundleIdentifier: process.env.IOS_BUNDLE_IDENTIFIER,
    }),
  },
  android: {
    ...config.android,
    ...(process.env.ANDROID_PACKAGE && {
      package: process.env.ANDROID_PACKAGE,
    }),
  },
  ...(process.env.EXPO_OWNER && { owner: process.env.EXPO_OWNER }),
  ...(process.env.EAS_PROJECT_ID && {
    extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
  }),
});
