import { uuid } from "expo";
import * as Apple from "expo-apple-authentication";
import { createURL } from "expo-linking";
import { openAuthSessionAsync } from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { auth, authBaseURL } from "@/lib/auth";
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
    // Only the attempt is public. Keep the verifier out of the browser and deep link.
    const verifier = Platform.OS === "web" ? null : uuid.v4();
    const callbackURL = verifier
      ? `${path}?attempt=${uuid.v4().toLowerCase()}`
      : mode === "link"
        ? new URL(path, location.href).href
        : (deletion?.callbackURL ?? location.href.split("#")[0]!);
    const { data } = await submit({
      provider,
      callbackURL,
      errorCallbackURL: callbackURL,
      ...(verifier && {
        disableRedirect: true,
        fetchOptions: { headers: { "x-mobile-verifier": verifier } },
      }),
    });
    if (
      data?.redirect !== !verifier ||
      !data.url ||
      new URL(data.url).origin !==
        (provider === "google"
          ? "https://accounts.google.com"
          : "https://appleid.apple.com")
    )
      throw new Error();
    if (verifier) {
      const proxy = new URL(`${authBaseURL}/expo-authorization-proxy`);
      proxy.searchParams.set("authorizationURL", data.url);
      const expected = createURL(callbackURL);
      const result = await openAuthSessionAsync(proxy.href, expected);
      if (result.type !== "success") throw new Error();
      if (mode === "link") {
        if (result.url !== expected) throw new Error();
        return true;
      }
      const code = new URL(result.url).searchParams.get("code");
      if (!code || result.url !== `${expected}&code=${code}`) throw new Error();
      const exchange = await auth!.$fetch<{ success: boolean }>(
        "/mobile/exchange",
        {
          method: "POST",
          body: { code, verifier },
        },
      );
      if (!exchange.data?.success) throw new Error();
      return true;
    }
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
