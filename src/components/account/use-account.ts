import { useEffect, useSyncExternalStore } from "react";
import { accounts, noAccount } from "@/lib/state/account";

export function useAccount(load = false) {
  useEffect(() => {
    if (load) void accounts.load();
  }, [load]);
  return useSyncExternalStore(accounts.subscribe, accounts.get, () => noAccount);
}
