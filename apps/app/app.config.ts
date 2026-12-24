import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "tstack",
  slug: "tstack-mobile",
  version: "0.0.0",
  platforms: ["ios", "android", "web"],
  scheme: "tstack-mobile",
  plugins: ["expo-dev-client", "expo-router", "expo-secure-store"],
  experiments: { typedRoutes: true },
  ios: {
    ...config.ios,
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
