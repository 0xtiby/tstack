let apiBaseUrl: string | undefined;

export function configureSdk(baseUrl: string): void {
  const url = new URL(baseUrl);
  if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash) {
    throw new Error(
      "The API base URL must be an HTTP(S) URL without a query or fragment.",
    );
  }
  apiBaseUrl = url.href.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  if (!apiBaseUrl)
    throw new Error("Call configureSdk(apiUrl) before using the SDK.");
  return apiBaseUrl;
}
