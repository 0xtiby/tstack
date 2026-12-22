import { Layers } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { en } from "@/i18n/en";

export function Screen({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f1f4fc" }}>
      <ScrollView contentContainerClassName="grow items-center justify-center p-5">
        <View className="w-full max-w-[520px] rounded-3xl border border-slate-200 bg-white p-6 md:p-9 lg:p-12">
          <View className="mb-7 flex-row items-center gap-3 border-b border-slate-200 pb-6">
            <View className="rounded-xl bg-indigo-600 p-2.5">
              <Layers size={24} color="white" />
            </View>
            <Text className="text-xl font-bold text-slate-950">{en.brand}</Text>
          </View>
          <Text
            accessibilityRole="header"
            className="mb-3 text-3xl font-bold tracking-tight text-slate-950 md:text-4xl"
          >
            {title}
          </Text>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
