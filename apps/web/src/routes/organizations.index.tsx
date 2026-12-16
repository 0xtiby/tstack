import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  OrganizationsPage,
  OrganizationError,
} from "../features/organizations/pages/organization.page";
import { organizationsOptions } from "../features/organizations/queries";

export const Route = createFileRoute("/organizations/")({
  staleTime: 0,
  gcTime: 0,
  loader: async ({ context }) => {
    const user = await context.identity.read();
    if (!user)
      throw redirect({ to: "/sign-in", search: { returnTo: "/account" } });
    if (!user.emailVerified) throw redirect({ to: "/verify-email" });
    const configuration = await context.queryClient.fetchQuery({
      ...organizationsOptions(user.id),
      staleTime: 0,
    });
    if (!configuration.collaborationEnabled) {
      const personal = configuration.organizations.find(
        (org) => org.id === `personal:${user.id}`,
      );
      if (!personal) throw new Error("Organization unavailable");
      throw redirect({
        to: "/organizations/$organizationId",
        params: { organizationId: personal.id },
      });
    }
    return { user };
  },
  component: Organizations,
  errorComponent: OrganizationError,
});

function Organizations() {
  return <OrganizationsPage user={Route.useLoaderData().user} />;
}
