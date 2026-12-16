import { createFileRoute } from "@tanstack/react-router";
import { ResetPasswordPage } from "../features/auth/recovery/recovery.page";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  component: ResetPasswordPage,
});
