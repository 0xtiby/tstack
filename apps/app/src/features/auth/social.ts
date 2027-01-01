import { uuid } from "expo";
import * as Apple from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { auth } from "@/lib/auth";
import { deletionReturn } from "./deletion-return";

declare const location: { href: string; replace(url: string): void };
const webClientId = () => process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

export function useSocialProviders() {
  const [apple, setApple] = useState(false);
  useEffect(() => {
    if (
      Platform.OS === "ios" &&
      process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === "true"
    )
      void Apple.isAvailableAsync().then(setApple, () => setApple(false));
  }, []);
  return {
    apple:
      Platform.OS === "ios"
        ? apple
        : process.env.EXPO_PUBLIC_APPLE_BROWSER_ENABLED === "true",
    google: !!webClientId() && (Platform.OS !== "ios" || apple),
  };
}

export async function authenticateSocial(
  provider: "apple" | "google",
  mode: "link" | "sign-in",
  path: string,
) {
  const submit = mode === "link" ? auth!.linkSocial : auth!.signIn.social;
  if (provider === "google" || Platform.OS !== "ios") {
    const deletion =
      Platform.OS === "web" && mode === "sign-in"
        ? deletionReturn(location.href)
        : undefined;
    // Android matches this entire prefix before Expo accepts session cookies.
    const callbackURL =
      Platform.OS !== "web"
        ? `${path}?attempt=${uuid.v4().toLowerCase()}`
        : mode === "link"
          ? new URL(path, location.href).href
          : (deletion?.callbackURL ?? location.href.split("#")[0]!);
    const { data } = await submit({
      provider,
      callbackURL,
      errorCallbackURL: callbackURL,
    });
    if (
      !data?.redirect ||
      !data.url ||
      new URL(data.url).origin !==
        (provider === "google"
          ? "https://accounts.google.com"
          : "https://appleid.apple.com")
    )
      throw new Error();
    // Expo finishes the browser session before returning. Recheck even on dismissal.
    if (Platform.OS !== "web") return true;
    deletion?.save();
    location.replace(data.url);
    return false;
  }
  const idToken = await appleProof(mode);
  if (!idToken) return false;
  const { data } = await submit({ provider, idToken });
  if (data?.redirect !== false) throw new Error();
  return true;
}

async function appleProof(mode: "link" | "sign-in") {
  const nonce = uuid.v4();
  const credential = await Apple.signInAsync({
    nonce,
    requestedScopes: [
      Apple.AppleAuthenticationScope.FULL_NAME,
      Apple.AppleAuthenticationScope.EMAIL,
    ],
  }).catch((error: unknown) => {
    if ((error as { code?: string } | null)?.code === "ERR_REQUEST_CANCELED")
      return null;
    throw error;
  });
  if (!credential) return;
  const { identityToken, fullName } = credential;
  if (!identityToken) throw new Error();
  const proof = { token: identityToken, nonce };
  if (mode === "link" || !fullName) return proof;
  return {
    ...proof,
    user: {
      name: {
        firstName: fullName.givenName ?? "",
        lastName: fullName.familyName ?? "",
      },
    },
  };
}
