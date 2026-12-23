import { notFound } from "next/navigation";
import { AccountPage } from "@/components/account/account-page";
import { accountsOn } from "@/lib/users/config";

export default function Page() {
  if (!accountsOn()) notFound();
  return <AccountPage />;
}
