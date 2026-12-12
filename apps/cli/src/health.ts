import { configureSdk, healthGetHealth } from "@tstack/sdk";
import { en } from "./i18n/en.js";

export async function health(): Promise<void> {
  try {
    configureSdk(process.env.TSTACK_API_URL ?? "");
  } catch {
    console.error(en.health.invalidApiUrl);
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
        ? error.status
        : undefined;
    console.error(en.health.requestFailed(status));
    process.exitCode = 1;
  }
}
