import { configureSdk, healthGetHealth } from "@tstack/sdk";

export async function health(): Promise<void> {
  try {
    configureSdk(process.env.TSTACK_API_URL ?? "");
  } catch {
    console.error(
      "error: Set TSTACK_API_URL to an absolute HTTP(S) API URL without a query or fragment.",
    );
    process.exitCode = 1;
    return;
  }

  try {
    const response = await healthGetHealth();
    console.log(JSON.stringify(response.data));
  } catch (error) {
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof error.status === "number"
        ? ` (HTTP ${error.status})`
        : "";
    console.error(
      `error: API health request failed${status}. Check TSTACK_API_URL and API availability, then retry.`,
    );
    process.exitCode = 1;
  }
}
