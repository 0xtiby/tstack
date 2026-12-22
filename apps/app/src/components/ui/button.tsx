import { ArrowRight } from "lucide-react-native";
import { Pressable, Text } from "react-native";

// Single-variant adaptation of the React Native Reusables Uniwind button.
export function Button({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="mt-7 min-h-12 flex-row items-center justify-center gap-3 rounded-xl bg-indigo-600 px-5 py-3 hover:bg-indigo-700 active:bg-indigo-800 focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <Text className="shrink text-base font-semibold text-white">{label}</Text>
      <ArrowRight size={18} color="white" />
    </Pressable>
  );
}
