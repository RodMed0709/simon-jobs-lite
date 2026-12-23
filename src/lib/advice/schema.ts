/** The advice buttons and their cards. Nothing here is a source: it never backs a fact in the CV. */

import { z } from "zod";

/** A long ad is about 5,000 characters. It travels again with every message, so this is also a limit on cost. */
export const MAX_AD_CHARS = 6000;
export const MIN_AD_CHARS = 60;

/** What a button asked for. It travels as its own part, so our words and the ad never count as said by the person. */
export const askSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("job"), ad: z.string().min(1).max(MAX_AD_CHARS) }),
  z.object({ kind: z.literal("improve") }),
  z.object({ kind: z.literal("career") }),
  /** One recommendation of the improvements card. */
  z.object({ kind: z.literal("fix"), what: z.string().min(1).max(600), needs: z.enum(["change", "fact"]) }),
  /** One rough line, to be written well: bullet `line` of the job or entry `id`. `answer` replies to a question about it. */
  z.object({ kind: z.literal("shine"), id: z.string().min(1).max(100), line: z.number().int().min(0).max(40), text: z.string().min(1).max(600), answer: z.string().min(1).max(300).optional() }),
]);
export type Ask = z.infer<typeof askSchema>;

const quote = z
  .string()
  .max(400)
  .describe('Text copied character by character from ONE field of the CV that proves it. "" when there is none.');

export const matchSchema = z.object({
  requirements: z
    .array(
      z.object({
        what: z.string().min(1).max(160).describe("One thing the ad asks for, in a few words"),
        status: z
          .enum(["have", "ask", "missing"])
          .describe('"have": the quote proves it. "ask": the CV has something related, or the person may well have it. "missing": nothing in the CV points to it.'),
        quote,
      }),
    )
    .min(1)
    .max(8),
});
export type Match = z.infer<typeof matchSchema>;

export const improveSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(160).describe("What to do, as a short instruction"),
        why: z.string().min(1).max(300).describe("One sentence: what it changes for whoever reads this CV"),
        quote: z.string().max(400).describe('The exact text of the CV it is about, copied from ONE field. "" when it is about something absent.'),
        needs: z
          .enum(["change", "fact"])
          .describe('"change": it can be written with what the CV already says. "fact": it needs a date, figure or detail only the person knows.'),
      }),
    )
    // The note asks for 3 to 5. Fewer are left when one of them asked for what the CV has.
    .min(1)
    .max(5),
});
export type Improvements = z.infer<typeof improveSchema>;

export const pathsSchema = z.object({
  paths: z
    .array(
      z.object({
        role: z.string().min(1).max(120).describe("The job or kind of work"),
        why: z.string().min(1).max(300).describe("One sentence on why it fits this person"),
        have: z.array(z.object({ what: z.string().min(1).max(160), quote })).max(4),
        missing: z.array(z.string().min(1).max(200)).min(1).max(4),
        learn: z
          .array(
            z.object({
              topic: z.string().min(1).max(120).describe("What to study, as somebody would type it in a search box. No schools, brands of courses, addresses or prices."),
              kind: z.enum(["course", "certification", "practice"]),
            }),
          )
          .min(1)
          .max(3),
      }),
    )
    .min(2)
    .max(3),
});
export type Paths = z.infer<typeof pathsSchema>;

/** The tools that only show a card, by name. */
export const cardSchemas = { matchJob: matchSchema, suggestImprovements: improveSchema, showPaths: pathsSchema } as const;
export type CardTool = keyof typeof cardSchemas;
export const cardTools = Object.keys(cardSchemas) as CardTool[];
