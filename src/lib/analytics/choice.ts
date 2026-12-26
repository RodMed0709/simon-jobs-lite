/** The answer about measuring. A cookie, so the server knows whether to ask when it sends the page. */

export const CHOICE_COOKIE = "simon-lite-analytics";

export type Choice = "yes" | "no";

export const isChoice = (value: unknown): value is Choice => value === "yes" || value === "no";
