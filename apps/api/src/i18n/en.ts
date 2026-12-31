import product from "../../../../package.json" with { type: "json" };

export const en = {
  health: {
    description: `Check whether the ${product.displayName} API responds with its health status. No authentication or input is required.`,
    requestFailed: "The API health check failed.",
  },
  http: {
    forbidden: "Forbidden",
    methodNotAllowed: "Method not allowed",
  },
} as const;
