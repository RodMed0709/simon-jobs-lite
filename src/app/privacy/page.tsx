import { notFound } from "next/navigation";
import { PrivacyPage } from "@/components/account/account-page";
import { AnalyticsNotice, AnalyticsPrivacyPage } from "@/components/analytics/analytics";
import { measurementId } from "@/lib/analytics/config";
import { accountsOn, responsible } from "@/lib/users/config";

/** It describes registration and measuring, so it exists only with one of them. */
export default function Page() {
  if (accountsOn()) return <PrivacyPage responsible={responsible()}><AnalyticsNotice /></PrivacyPage>;
  if (!measurementId()) notFound();
  return <AnalyticsPrivacyPage responsible={responsible()} />;
}
