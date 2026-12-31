import {
  closeSync,
  constants,
  ftruncateSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { accountGetCurrent, configureSdk } from "@tstack/sdk";
import { en } from "./i18n/en.js";

const copy = en.auth;
const directory = join(homedir(), ".tstack");
const file = join(directory, "cli-auth.json");
const owner = "@tstack/cli";
const client_id = "cli";

function fail(message: string) {
  console.error(message);
  process.exitCode = 1;
}

function secureUrl(value: string) {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw new Error();
  return url.href.replace(/\/+$/, "");
}

type Credentials = {
  owner: string;
  api: string;
  access: string;
  refresh: string;
  expires: number;
};

function readCredentials() {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isFile() || stat.nlink !== 1) throw new Error();
  const saved = readFileSync(file, "utf8");
  const credentials: Credentials = JSON.parse(saved);
  if (
    credentials?.owner !== owner ||
    typeof credentials.api !== "string" ||
    typeof credentials.access !== "string" ||
    typeof credentials.refresh !== "string" ||
    !Number.isFinite(credentials.expires)
  )
    throw new Error();
  return { saved, credentials };
}

async function exchange(
  api: string,
  grant: Record<string, string>,
  signal: AbortSignal,
) {
  const response = await fetch(`${api}/api/auth/oauth2/token`, {
    method: "POST",
    redirect: "error",
    signal,
    body: new URLSearchParams({ client_id, ...grant }),
  });
  const data = await response.json();
  if (!response.ok && typeof data.error === "string")
    return data.error as string;
  if (
    !response.ok ||
    !data.access_token ||
    !data.refresh_token ||
    !(data.expires_in > 0 && data.expires_in <= 300)
  )
    throw new Error();
  return {
    owner,
    api,
    access: data.access_token,
    refresh: data.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
  } satisfies Credentials;
}

async function requestCode(api: string) {
  const response = await fetch(`${api}/api/auth/device/code`, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_id }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error();
  const { user_code, device_code, verification_uri, expires_in, interval } =
    await response.json();
  if (
    !/^[A-Z2-9]{8}$/.test(user_code) ||
    !device_code ||
    !(interval >= 1 && expires_in > 0)
  )
    throw new Error();
  console.log(copy.verify(secureUrl(verification_uri), user_code));
  return {
    device_code,
    signal: AbortSignal.timeout(expires_in * 1000),
    interval: interval * 1000,
  };
}

export async function login() {
  let deadline: AbortSignal | undefined;
  try {
    const api = secureUrl(process.env.TSTACK_API_URL ?? "");
    if (readCredentials()) rmSync(file, { force: true });
    const { device_code, signal, interval } = await requestCode(api);
    deadline = signal;
    let wait = interval;
    for (;;) {
      await delay(wait, undefined, { signal });
      const result = await exchange(
        api,
        {
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code,
        },
        signal,
      );
      if (result === "authorization_pending") continue;
      if (result === "slow_down") {
        wait += 5000;
        continue;
      }
      if (result === "access_denied") return fail(copy.denied);
      if (result === "expired_token") return fail(copy.expired);
      if (typeof result === "string") throw new Error();
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      writeFileSync(file, JSON.stringify(result), { flag: "wx", mode: 0o600 });
      console.log(copy.connected);
      return;
    }
  } catch {
    fail(deadline?.aborted ? copy.expired : copy.failed);
  }
}

export async function whoami() {
  try {
    const api = secureUrl(process.env.TSTACK_API_URL ?? "");
    configureSdk(api);
    const { saved, credentials } = readCredentials() ?? {};
    if (credentials?.api !== api) throw new Error();
    const signal = AbortSignal.timeout(15000);
    let access = credentials.access;
    if (credentials.expires <= Date.now() + 5000) {
      const result = await exchange(
        api,
        { grant_type: "refresh_token", refresh_token: credentials.refresh },
        signal,
      );
      if (typeof result === "string") throw new Error();
      // Check the same file we update, without recreating it after logout.
      const fd = openSync(file, constants.O_RDWR | constants.O_NOFOLLOW);
      try {
        if (readFileSync(fd, "utf8") !== saved) throw new Error();
        const bytes = writeSync(fd, JSON.stringify(result), 0);
        ftruncateSync(fd, bytes);
      } finally {
        closeSync(fd);
      }
      access = result.access;
    }
    const { data } = await accountGetCurrent({
      headers: { authorization: `Bearer ${access}` },
      redirect: "error",
      signal,
    });
    console.log(JSON.stringify({ id: data.id, email: data.email }));
  } catch {
    fail(copy.required);
  }
}

export function logout() {
  try {
    if (readCredentials()) rmSync(file, { force: true });
    console.log(copy.disconnected);
  } catch {
    fail(copy.removeFailed);
  }
}
