import { useLocalSearchParams } from "expo-router";
import { DeleteAccountScreen } from "@/features/auth/screens/delete-account.screen";

export default function DeleteAccount() {
  const { "#": token } = useLocalSearchParams<{ "#"?: string }>();
  return <DeleteAccountScreen key={token} token={token} />;
}
