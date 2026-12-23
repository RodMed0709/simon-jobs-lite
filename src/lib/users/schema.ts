import { z } from "zod";
import { langSchema, type Lang } from "../cv/schema";

export const MAX_NAME = 80;

/** Control, direction and invisible characters: they have no place in a name and can disguise text. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const name = z.string().max(400).transform((text) => text.normalize("NFC").trim().replace(/ +/g, " ")).pipe(z.string().min(1).max(MAX_NAME).refine((text) => !HIDDEN.test(text) && /\p{L}/u.test(text)));
const email = z.string().min(3).max(300);

export const askSchema = z.strictObject({ name, email, lang: langSchema });
export const confirmSchema = z.strictObject({
  name,
  email,
  lang: langSchema,
  /** Wants news by email. Left out or false unless the person ticked the box. */
  news: z.boolean().default(false),
  code: z.string().max(20).transform((text) => text.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{6}$/)),
});
export const editSchema = z.strictObject({ name: name.optional(), news: z.boolean().optional() });

/** What the page knows about whoever is signed in. */
export type Account = { name: string; email: string; since: string; news: boolean };

/** Everything the server keeps about a person. */
export type User = {
  name: string;
  email: string;
  lang: Lang;
  /** ISO dates: first confirmation, last one, and since when they want news (null: they do not). */
  createdAt: string;
  confirmedAt: string;
  newsSince: string | null;
  /** Hash of each open session, and when it ends in epoch seconds. */
  sessions: Record<string, number>;
};

export type UsersError =
  | "bad_request" | "bad_name" | "bad_email" | "throwaway" | "too_many" | "mail_failed" | "wrong_code" | "code_expired" | "signed_out" | "unavailable";
