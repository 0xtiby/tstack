import {
  createFileRoute,
  type SearchSchemaInput,
} from "@tanstack/react-router";
import { AuthPage } from "../features/auth/pages/auth.page";
import { safeReturnPath } from "../features/auth/session";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (
    search: { returnTo?: unknown; verified?: unknown } & SearchSchemaInput,
  ) => ({
    returnTo: safeReturnPath(search.returnTo),
    verified: search.verified === 1 ? (1 as const) : undefined,
  }),
  component: SignIn,
});

function SignIn() {
  const { returnTo, verified } = Route.useSearch();
  return (
    <AuthPage mode="sign-in" returnTo={returnTo} verified={verified === 1} />
  );
}
