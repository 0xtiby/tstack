import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccountError } from "../features/auth/pages/account.page";
import { SessionsPage } from "../features/auth/sessions/sessions.page";

export const Route = createFileRoute("/sessions")({
  staleTime: 0,
  gcTime: 0,
  loader: async ({ context }) => {
    const user = await context.identity.read();
    if (!user)
      throw redirect({ to: "/sign-in", search: { returnTo: "/sessions" } });
    if (!user.emailVerified) throw redirect({ to: "/verify-email" });
  },
  component: SessionsPage,
  errorComponent: AccountError,
});
