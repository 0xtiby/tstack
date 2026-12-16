import { createFileRoute, redirect } from "@tanstack/react-router";
import { AccountError, AccountPage } from "../features/auth/pages/account.page";

export const Route = createFileRoute("/account")({
  staleTime: 0,
  gcTime: 0,
  loader: async ({ context }) => {
    const user = await context.identity.read();
    if (!user)
      throw redirect({ to: "/sign-in", search: { returnTo: "/account" } });
    if (!user.emailVerified) throw redirect({ to: "/verify-email" });
    return { user };
  },
  component: Account,
  errorComponent: AccountError,
});

function Account() {
  const { user } = Route.useLoaderData();
  return <AccountPage user={user} />;
}
