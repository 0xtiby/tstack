import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { Identity } from "../../auth/identity";
import { getAuthClient } from "../../auth/session";
import { en } from "../../../i18n/en";
import { organizationOptions, organizationsOptions } from "../queries";

export function OrganizationsPage({ user }: { user: Identity }) {
  const router = useRouter();
  const { data } = useSuspenseQuery(organizationsOptions(user.id));
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function create(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const { data: organization, error } =
        await getAuthClient().organization.create({
          name: name.trim(),
          slug: crypto.randomUUID(),
          keepCurrentActiveOrganization: true,
        });
      if (error || !organization) throw new Error();
      await router.options.context.queryClient.invalidateQueries({
        queryKey: ["organizations", user.id],
      });
      await router.navigate({
        to: "/organizations/$organizationId",
        params: { organizationId: organization.id },
      });
    } catch {
      setMessage(en.organizations.createDenied);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <h1>{en.organizations.heading}</h1>
      <ul>
        {data.organizations.map((org) => (
          <li key={org.id}>
            <Link
              to="/organizations/$organizationId"
              params={{ organizationId: org.id }}
            >
              {org.name}
            </Link>
          </li>
        ))}
      </ul>
      {data.collaborationEnabled && (
        <form onSubmit={(event) => void create(event)}>
          <fieldset disabled={pending}>
            <label>
              {en.organizations.name}
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button type="submit">
              {pending ? en.auth.working : en.organizations.create}
            </button>
          </fieldset>
        </form>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}

export function OrganizationError() {
  const router = useRouter();
  return (
    <section className="auth-panel" role="alert">
      <h1>{en.organizations.unavailableHeading}</h1>
      <p>{en.organizations.unavailable}</p>
      <button type="button" onClick={() => void router.invalidate()}>
        {en.error.retry}
      </button>
      <p>
        <Link to="/account">{en.auth.account}</Link>
      </p>
    </section>
  );
}

export function OrganizationPage({
  user,
  organizationId,
}: {
  user: Identity;
  organizationId: string;
}) {
  const router = useRouter();
  const { data: organization } = useSuspenseQuery(
    organizationOptions(user.id, organizationId),
  );
  const { data: configuration } = useSuspenseQuery(
    organizationsOptions(user.id),
  );
  const [name, setName] = useState(organization.name);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const role = organization.members.find(
    (member) => member.userId === user.id,
  )?.role;
  async function rename(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const { error } = await getAuthClient().organization.update({
        organizationId,
        data: { name: name.trim() },
      });
      if (error) {
        await router.invalidate();
        throw new Error();
      }
      await router.options.context.queryClient.invalidateQueries({
        queryKey: ["organizations", user.id],
      });
      await router.invalidate();
      setMessage(en.organizations.saved);
    } catch {
      setMessage(en.organizations.renameDenied);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.organizations.heading}</p>
      <h1>{organization.name}</h1>
      <p>{en.organizations.context}</p>
      {configuration.collaborationEnabled && (
        <nav aria-label={en.organizations.switch}>
          <ul>
            {configuration.organizations.map((org) => (
              <li key={org.id}>
                <Link
                  to="/organizations/$organizationId"
                  params={{ organizationId: org.id }}
                  aria-current={org.id === organizationId ? "page" : undefined}
                  onClick={() => {
                    void getAuthClient().organization.setActive({
                      organizationId: org.id,
                    });
                  }}
                >
                  {org.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/organizations">{en.organizations.manage}</Link>
        </nav>
      )}
      {role === "owner" || role === "admin" ? (
        <form onSubmit={(event) => void rename(event)}>
          <fieldset disabled={pending}>
            <label>
              {en.organizations.name}
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button type="submit">
              {pending ? en.auth.working : en.organizations.save}
            </button>
          </fieldset>
        </form>
      ) : (
        <p>{en.organizations.readOnly}</p>
      )}
      {message && (
        <p role={message === en.organizations.saved ? "status" : "alert"}>
          {message}
        </p>
      )}
    </section>
  );
}
