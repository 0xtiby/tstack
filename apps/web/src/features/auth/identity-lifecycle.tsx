import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { identityEvent } from "./session";

export function IdentityLifecycle() {
  const router = useRouter();
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== identityEvent) return;
      router.options.context.identity.reset();
      void router.navigate({ to: "/sign-in", replace: true });
    };
    const revalidate = () => {
      if (
        ["/account", "/account-security", "/sessions"].includes(
          router.state.location.pathname,
        ) ||
        router.state.location.pathname.startsWith("/organizations")
      )
        void router.invalidate();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) revalidate();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("focus", revalidate);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("focus", revalidate);
      window.removeEventListener("pageshow", restored);
    };
  }, [router]);
  return null;
}
