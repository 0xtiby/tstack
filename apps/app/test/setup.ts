// Reanimated 4.7 loads native CSS event handlers even from its Jest mock.
jest.mock("react-native-reanimated/src/initializers.native", () => ({
  initializeReanimatedModule: jest.fn(),
}));
