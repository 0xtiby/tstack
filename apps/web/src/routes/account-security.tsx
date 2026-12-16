import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccountError } from "../features/auth/pages/account.page";
import { SecurityPage } from "../features/auth/recovery/security.page";

export const Route = createFileRoute("/account-security")({
  staleTime: 0,
  gcTime: 0,
  loader: async ({ context }) => {
    const user = await context.identity.read();
    if (!user)
      throw redirect({ to: "/sign-in", search: { returnTo: "/account" } });
    if (!user.emailVerified) throw redirect({ to: "/verify-email" });
    return { user };
  },
  component: Security,
  errorComponent: AccountError,
});

function Security() {
  return <SecurityPage user={Route.useLoaderData().user} />;
}
