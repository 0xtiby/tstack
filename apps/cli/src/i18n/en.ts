import product from "../../../../package.json" with { type: "json" };

export const en = {
  description: `Command-line client for the ${product.displayName} SaaS API.`,
  auth: {
    description: "Manage local CLI access.",
    login: "Connect this terminal using a browser.",
    whoami: "Show the signed-in account.",
    logout: "Remove local credentials.",
    verify: (url: string, code: string) =>
      `Open ${url} and enter ${code}. Waiting for approval…`,
    connected: "Signed in.",
    disconnected: "Signed out.",
    denied: "error: Access denied. Run tstack auth login to start again.",
    expired: "error: Code expired. Run tstack auth login to start again.",
    failed:
      "error: Could not connect. Check TSTACK_API_URL and retry tstack auth login.",
    required: "error: Cannot access your account. Run tstack auth login.",
    removeFailed:
      "error: Could not remove credentials. Check permissions on ~/.tstack.",
  },
  health: {
    description: "Check API health.",
    invalidApiUrl:
      "error: Set TSTACK_API_URL to an absolute HTTP(S) API URL without a query or fragment.",
    requestFailed: (status?: number) =>
      `error: API health request failed${status === undefined ? "" : ` (HTTP ${status})`}. Check TSTACK_API_URL and API availability, then retry.`,
  },
} as const;
