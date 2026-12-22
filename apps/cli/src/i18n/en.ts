export const en = {
  description: "Command-line client for the TStack SaaS API.",
  health: {
    description: "Check API health.",
    invalidApiUrl:
      "error: Set TSTACK_API_URL to an absolute HTTP(S) API URL without a query or fragment.",
    requestFailed: (status?: number) =>
      `error: API health request failed${status === undefined ? "" : ` (HTTP ${status})`}. Check TSTACK_API_URL and API availability, then retry.`,
  },
} as const;
