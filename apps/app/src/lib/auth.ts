import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import * as SecureStore from "expo-secure-store";
import product from "../../../../package.json";
import { configurationError } from "./sdk";

export const authBaseURL = `${process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "")}/api/auth`;

export const auth = configurationError
  ? null
  : createAuthClient({
      baseURL: authBaseURL,
      disableDefaultFetchPlugins: true,
      plugins: [
        emailOTPClient(),
        expoClient({
          scheme: product.scheme,
          storage: SecureStore,
          disableCache: true,
        }),
      ],
    });
