import { z } from "zod";
import {
  certificationSchema,
  customEntrySchema,
  educationSchema,
  experienceSchema,
  languageSchema,
  personSchema,
  skillGroupSchema,
} from "./schema";

/** Where something goes. The most specific one wins; without any, each operation has its usual place. */
const place = {
  before: z.string().max(200).optional().describe("What it goes right before. The clearest way to give a place"),
  after: z.string().max(200).optional().describe("What it goes right after"),
  position: z.enum(["first", "last", "one_up", "one_down"]).optional().describe("Only when there is no before or after"),
};
export type Place = { before?: string; after?: string; position?: "first" | "last" | "one_up" | "one_down" };

/** A key ("skills"), "custom.<id>", or the title on the page: a section made in the same proposal has no id yet. */
const section = z.string().min(1).max(80);

// The model leaves out what it does not know. A patch has no defaults: they would erase what is there.
const newEntry = z.object({
  title: customEntrySchema.shape.title.default(""),
  subtitle: customEntrySchema.shape.subtitle.default("").describe("Organization only"),
  location: customEntrySchema.shape.location.default(""),
  start: customEntrySchema.shape.start.default(""),
  end: customEntrySchema.shape.end.default(""),
  bullets: customEntrySchema.shape.bullets.default([]),
});

/** One edit to the CV. The assistant never writes the CV: it proposes these. */
export const operationSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("setPerson"), patch: personSchema.partial() }),
  z.object({ op: z.literal("setSummary"), value: z.string().max(1500) }),

  // `id` is left out: applyOperations assigns it.
  z.object({ op: z.literal("addExperience"), item: experienceSchema.omit({ id: true }), index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("updateExperience"), id: z.string(), patch: experienceSchema.omit({ id: true }).partial() }),
  z.object({ op: z.literal("addEducation"), item: educationSchema.omit({ id: true }), index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("updateEducation"), id: z.string(), patch: educationSchema.omit({ id: true }).partial() }),
  z.object({ op: z.literal("addCertification"), item: certificationSchema.omit({ id: true }), index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("updateCertification"), id: z.string(), patch: certificationSchema.omit({ id: true }).partial() }),
  z.object({ op: z.literal("addSkillGroup"), item: skillGroupSchema.omit({ id: true }), index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("updateSkillGroup"), id: z.string(), patch: skillGroupSchema.omit({ id: true }).partial() }),
  z.object({ op: z.literal("addLanguage"), item: languageSchema.omit({ id: true }), index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("updateLanguage"), id: z.string(), patch: languageSchema.omit({ id: true }).partial() }),

  z.object({
    op: z.literal("removeItem"),
    section: z.enum(["experience", "education", "certifications", "skills", "languages"]),
    id: z.string(),
  }),
  z.object({ op: z.literal("setSectionOrder"), order: z.array(section).max(20) }),

  // The structure of the page. lib/cv/structure.ts applies these.
  z.object({ op: z.literal("addSection"), title: z.string().trim().min(1).max(80), entries: z.array(newEntry).max(20).default([]), ...place }),
  z.object({ op: z.literal("renameSection"), section, title: z.string().trim().max(80) }),
  z.object({ op: z.literal("moveSection"), section, ...place }),
  z.object({ op: z.literal("swapSections"), section, with: section }),
  z.object({ op: z.literal("hideSection"), section }),
  z.object({ op: z.literal("showSection"), section, ...place }),
  z.object({ op: z.literal("removeSection"), section }),
  z.object({ op: z.literal("addEntry"), section, item: newEntry, ...place }),
  z.object({ op: z.literal("updateEntry"), id: z.string(), patch: customEntrySchema.omit({ id: true }).partial() }),
  z.object({ op: z.literal("removeEntry"), id: z.string() }),
  z.object({ op: z.literal("moveItem"), id: z.string(), section: section.optional(), ...place }),
  z.object({ op: z.literal("moveBullet"), from: z.string(), text: z.string().min(1).max(600), to: z.string().max(80), position: place.position }),
]);
export type Operation = z.infer<typeof operationSchema>;

/**
 * What the model can write. A small one makes mistakes when it copies the whole order to move one section, so it
 * only gets moveSection. Proposals saved before that still open.
 */
const offered = z.discriminatedUnion("op", operationSchema.options.filter((option) => option.shape.op.value !== "setSectionOrder") as unknown as typeof operationSchema.options);

/** Input of the `proposeChanges` tool. It has no server-side execute: the person decides. */
export const proposalSchema = z.object({
  reason: z.string().max(400).describe("One plain sentence for the person: what changes and why."),
  operations: z.array(operationSchema).min(1).max(12),
});
export type Proposal = z.infer<typeof proposalSchema>;

export const offeredProposalSchema = proposalSchema.extend({ operations: z.array(offered).min(1).max(12) });

/** Output the browser sends back for a proposal. */
/** "undone": accepted and later taken back with Undo. The page works it out when it sends the talk. */
export type ProposalOutcome = { decision: "accepted" | "rejected" | "undone" };
