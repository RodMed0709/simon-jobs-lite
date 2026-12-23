import { z } from "zod";
import {
  certificationSchema,
  educationSchema,
  experienceSchema,
  languageSchema,
  personSchema,
  sectionKeySchema,
  skillGroupSchema,
} from "./schema";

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
  z.object({ op: z.literal("setSectionOrder"), order: z.array(sectionKeySchema) }),
]);
export type Operation = z.infer<typeof operationSchema>;

/** Input of the `proposeChanges` tool. It has no server-side execute: the person decides. */
export const proposalSchema = z.object({
  reason: z.string().max(400).describe("One plain sentence for the person: what changes and why."),
  operations: z.array(operationSchema).min(1).max(12),
});
export type Proposal = z.infer<typeof proposalSchema>;

/** Output the browser sends back for a proposal. */
/** "undone": accepted and later taken back with Undo. The page works it out when it sends the talk. */
export type ProposalOutcome = { decision: "accepted" | "rejected" | "undone" };
