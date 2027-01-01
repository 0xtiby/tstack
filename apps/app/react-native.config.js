// Without the iOS client, the Expo plugin cannot configure Google's static pods.
module.exports = {
  dependencies: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim()
    ? {}
    : { "react-native-nitro-google-signin": { platforms: { ios: null } } },
};
