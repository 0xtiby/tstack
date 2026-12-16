import { createFileRoute } from "@tanstack/react-router";
import { ForgotPasswordPage } from "../features/auth/recovery/recovery.page";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});
