import { Link, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { en } from "../../../i18n/en";
import { broadcastIdentityChange, getAuthClient } from "../session";

type Device = ReturnType<typeof getAuthClient>["$Infer"]["Session"]["session"];

async function readDevices() {
  const auth = getAuthClient();
  const [listed, current] = await Promise.all([
    auth.listSessions(),
    auth.getSession(),
  ]);
  if (listed.error || current.error) throw listed.error ?? current.error;
  if (!current.data) throw new Error();
  return { devices: listed.data ?? [], currentId: current.data.session.id };
}

export function SessionsPage() {
  const router = useRouter();
  const active = useRef(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [pending, setPending] = useState(true);
  const [message, setMessage] = useState("");
  const [reauthenticate, setReauthenticate] = useState(false);
  const handleFailure = useCallback(
    async (error: unknown) => {
      if (!active.current) return;
      if (error && typeof error === "object") {
        if ("status" in error && error.status === 401) {
          router.options.context.identity.reset();
          await router.navigate({
            to: "/sign-in",
            search: { returnTo: "/sessions" },
            replace: true,
          });
          return;
        }
        setReauthenticate(
          "code" in error && error.code === "SESSION_NOT_FRESH",
        );
      }
      setMessage(en.auth.unavailable);
    },
    [router],
  );
  useEffect(() => {
    active.current = true;
    void readDevices()
      .then((snapshot) => {
        if (!active.current) return;
        setCurrentId(snapshot.currentId);
        setDevices(snapshot.devices);
      })
      .catch(handleFailure)
      .finally(() => {
        if (active.current) setPending(false);
      });
    return () => {
      active.current = false;
    };
  }, [handleFailure]);
  async function revoke(device?: Device) {
    setPending(true);
    setMessage("");
    try {
      const auth = getAuthClient();
      const result = device
        ? await auth.revokeSession({ token: device.token })
        : await auth.revokeOtherSessions();
      if (!active.current) return;
      if (result.error) throw result.error;
      if (!result.data?.status) throw new Error();
      if (device?.id === currentId) {
        router.options.context.identity.reset();
        broadcastIdentityChange();
        await router.navigate({ to: "/sign-in", replace: true });
        return;
      }
      const snapshot = await readDevices();
      if (!active.current) return;
      setCurrentId(snapshot.currentId);
      setDevices(snapshot.devices);
    } catch (error) {
      await handleFailure(error);
    } finally {
      if (active.current) setPending(false);
    }
  }
  return (
    <section className="auth-panel" aria-busy={pending}>
      <h1>{en.sessions.heading}</h1>
      <p>{en.sessions.description}</p>
      {pending && <p role="status">{en.auth.working}</p>}
      {message && (
        <p role="alert">
          {reauthenticate ? en.sessions.reauthenticate : message}
        </p>
      )}
      {reauthenticate ? (
        <Link to="/sign-in" search={{ returnTo: "/sessions" }}>
          {en.sessions.signInAgain}
        </Link>
      ) : (
        <>
          <ul className="session-list">
            {devices.map((device) => (
              <li key={device.id}>
                <strong>{device.userAgent || en.sessions.unknownDevice}</strong>
                {device.id === currentId && <p>{en.sessions.current}</p>}
                <p>
                  {en.sessions.lastActive}{" "}
                  <time dateTime={new Date(device.updatedAt).toISOString()}>
                    {new Date(device.updatedAt).toLocaleString(en.locale)}
                  </time>
                </p>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`${en.sessions.revoke} ${device.userAgent || en.sessions.unknownDevice}`}
                  onClick={() => void revoke(device)}
                >
                  {en.sessions.revoke}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={pending || devices.length < 2}
            onClick={() => void revoke()}
          >
            {en.sessions.revokeOthers}
          </button>
        </>
      )}
      <p>
        <Link to="/account">{en.auth.account}</Link>
      </p>
    </section>
  );
}
