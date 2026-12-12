import { createFileRoute } from "@tanstack/react-router";
import { getHealthGetHealthQueryOptions } from "@tstack/sdk/react-query";
import {
  HealthPage,
  HealthPageSkeleton,
} from "../features/health/components/screens/health-page";
import { en } from "../i18n/en";

export const Route = createFileRoute("/health")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(getHealthGetHealthQueryOptions());
  },
  head: () => ({ meta: [{ title: en.health.title }] }),
  component: HealthPage,
  pendingComponent: HealthPageSkeleton,
});
