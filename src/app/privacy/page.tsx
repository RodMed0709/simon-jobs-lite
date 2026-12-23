import { notFound } from "next/navigation";
import { PrivacyPage } from "@/components/account/account-page";
import { accountsOn, responsible } from "@/lib/users/config";

/** It describes registration, so it exists only with it. */
export default function Page() {
  if (!accountsOn()) notFound();
  return <PrivacyPage responsible={responsible()} />;
}
