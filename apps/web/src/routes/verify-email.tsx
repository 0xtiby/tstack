import { createFileRoute } from "@tanstack/react-router";
import { VerifyEmailPage } from "../features/auth/pages/verify-email.page";

export const Route = createFileRoute("/verify-email")({
  component: VerifyEmailPage,
});
