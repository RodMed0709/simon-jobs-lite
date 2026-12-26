import { createAnalytics } from "./analytics";

export const analytics = createAnalytics(() => (typeof window === "undefined" ? null : window));

/** Counts something the person did. It never fails and never waits. */
export const track = analytics.track;
