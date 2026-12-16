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
    return { userId: user.id };
  },
  component: Sessions,
  errorComponent: AccountError,
});

function Sessions() {
  const { userId } = Route.useLoaderData();
  const updatedAt = Route.useMatch({ select: (match) => match.updatedAt });
  return <SessionsPage key={userId} updatedAt={updatedAt} />;
}
