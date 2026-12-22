import type { Lang } from "../lib/cv/schema";
import { en } from "./en";
import { es, type Dictionary } from "./es";

export type { Dictionary };
export const dictionaries: Record<Lang, Dictionary> = { es, en };
