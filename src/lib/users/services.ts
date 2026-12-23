/** Which store and mailer this deployment uses. The fakes only exist outside production. */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { accountsReady } from "./config";
import { SesMailer, TerminalMailer, type Mailer } from "./mailer";
import { DynamoUserStore, MemoryUserStore, type UserStore } from "./store";

export type Services = { store: UserStore; mailer: Mailer };

// Next bundles each route on its own; the global lets them share one memory while developing.
const shared = globalThis as typeof globalThis & { simonUsers?: { key: string; services: Services } };

/** Null when production lacks a setting: nobody gets in, instead of everybody. */
export function services(): Services | null {
  if (!accountsReady()) return null;
  const { USERS_TABLE: table, MAIL_FROM: from, MAIL_TENANT: tenant, USERS_REGION: region } = process.env;
  const production = process.env.NODE_ENV === "production";
  const key = [table, from, tenant, region].join("|");
  if (shared.simonUsers?.key !== key) {
    const options = { region: region || undefined, maxAttempts: 2 };
    shared.simonUsers = {
      key,
      services: {
        store: table ? new DynamoUserStore(table, new DynamoDBClient(options)) : new MemoryUserStore(),
        mailer: from && tenant && production ? new SesMailer(from, tenant, new SESv2Client(options)) : new TerminalMailer(),
      },
    };
  }
  return shared.simonUsers.services;
}
