import { Slot } from "expo-router";
import { SessionGate } from "@/features/auth/session-gate";

export default function PrivateLayout() {
  return (
    <SessionGate>
      <Slot />
    </SessionGate>
  );
}
