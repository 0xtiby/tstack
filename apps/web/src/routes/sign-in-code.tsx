import {
  createFileRoute,
  type SearchSchemaInput,
} from "@tanstack/react-router";
import { OtpPage } from "../features/auth/otp/otp.page";
import { safeReturnPath } from "../features/auth/session";

export const Route = createFileRoute("/sign-in-code")({
  validateSearch: (search: { returnTo?: unknown } & SearchSchemaInput) => ({
    returnTo: safeReturnPath(search.returnTo),
  }),
  component: SignInCode,
});

function SignInCode() {
  return <OtpPage returnTo={Route.useSearch().returnTo} />;
}
