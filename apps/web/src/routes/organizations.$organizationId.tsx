import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  OrganizationPage,
  OrganizationError,
} from "../features/organizations/pages/organization.page";
import {
  organizationOptions,
  organizationsOptions,
} from "../features/organizations/queries";

export const Route = createFileRoute("/organizations/$organizationId")({
  staleTime: 0,
  gcTime: 0,
  loader: async ({ context, params }) => {
    const user = await context.identity.read();
    if (!user)
      throw redirect({ to: "/sign-in", search: { returnTo: "/account" } });
    if (!user.emailVerified) throw redirect({ to: "/verify-email" });
    try {
      await Promise.all([
        context.queryClient.fetchQuery({
          ...organizationsOptions(user.id),
          staleTime: 0,
        }),
        context.queryClient.fetchQuery({
          ...organizationOptions(user.id, params.organizationId),
          staleTime: 0,
        }),
      ]);
    } catch (error) {
      context.queryClient.removeQueries({
        queryKey: ["organizations", user.id],
      });
      throw error;
    }
    return { user };
  },
  component: Organization,
  errorComponent: OrganizationError,
});

function Organization() {
  const { user } = Route.useLoaderData();
  const { organizationId } = Route.useParams();
  return (
    <OrganizationPage
      key={organizationId}
      user={user}
      organizationId={organizationId}
    />
  );
}
