import { uuid } from "expo";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

declare const sessionStorage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const key = "pending-account-deletion";

export function deletionReturn(href: string) {
  const url = new URL(href);
  if (url.pathname !== "/delete-account" || !url.hash) return;
  // Only an independent, single-use correlation ID goes through OAuth.
  const id = uuid.v4();
  const token = url.hash.slice(1);
  return {
    callbackURL: `${url.origin}/delete-account?resumeDeletion=${id}`,
    save() {
      const expiresAt = Date.now() + 10 * 60_000;
      sessionStorage.setItem(key, JSON.stringify({ id, token, expiresAt }));
    },
  };
}

export function useDeletionToken(fragment?: string, resumeDeletion?: string) {
  const [restored] = useState(() => {
    if (Platform.OS !== "web" || fragment || !resumeDeletion) return;
    try {
      const value = sessionStorage.getItem(key);
      if (!value) return;
      const pending = JSON.parse(value);
      if (
        pending.id === resumeDeletion &&
        typeof pending.token === "string" &&
        typeof pending.expiresAt === "number" &&
        pending.expiresAt > Date.now()
      )
        return { id: resumeDeletion, token: pending.token as string };
    } catch {
      // Missing or unavailable tab storage is not a deletion proof.
    }
  });
  useEffect(() => {
    if (Platform.OS !== "web") return;
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Browsers can disable storage entirely.
    }
  }, [fragment, resumeDeletion]);
  return (
    fragment ?? (restored?.id === resumeDeletion ? restored?.token : undefined)
  );
}
