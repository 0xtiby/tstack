import expo from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

export default withUniwindConfig(expo.getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "./src/global.css",
});
