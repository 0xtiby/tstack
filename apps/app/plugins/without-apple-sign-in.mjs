import plugins from "expo/config-plugins";

// Expo auto-applies the installed Apple plugin even when usesAppleSignIn is false.
export default (config) =>
  plugins.withEntitlementsPlist(config, (mod) => {
    delete mod.modResults["com.apple.developer.applesignin"];
    return mod;
  });
