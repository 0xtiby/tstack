import { useLocalSearchParams } from "expo-router";
import { useDeletionToken } from "@/features/auth/deletion-return";
import { DeleteAccountScreen } from "@/features/auth/screens/delete-account.screen";

export default function DeleteAccount() {
  const { "#": fragment, resumeDeletion } = useLocalSearchParams<{
    "#"?: string;
    resumeDeletion?: string;
  }>();
  const token = useDeletionToken(fragment, resumeDeletion);
  return <DeleteAccountScreen key={token} token={token} />;
}
