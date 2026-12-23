module.exports = {
  preset: "jest-expo",
  // The first router render transforms the native stack on a cold cache.
  testTimeout: 60000,
  restoreMocks: true,
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],
  transform: { "\\.css$": "jest-expo/src/preset/assetFileTransformer.js" },
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^lucide-react-native$": require.resolve("lucide-react-native"),
  },
};
