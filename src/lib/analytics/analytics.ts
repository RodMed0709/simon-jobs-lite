/** Google Analytics, only with an id and only after a yes. Until then nothing of Google is loaded or stored. */

import { CHOICE_COOKIE, isChoice, type Choice } from "./choice";
import { isEvent, type EventName, type EventRest } from "./events";
import { cleanPage, cleanReferrer } from "./urls";

export type AnalyticsState = {
  /** Null when this deployment does not measure. */
  id: string | null;
  /** Null until the person answers. */
  choice: Choice | null;
  /** The browser sends Global Privacy Control: a no that wins over any answer. */
  signal: boolean;
};

const HALF_A_YEAR = 60 * 60 * 24 * 180;

type Tagged = Window & { dataLayer?: unknown[]; [disable: `ga-disable-${string}`]: boolean };

export function createAnalytics(browser: () => Window | null) {
  let state: AnalyticsState = { id: null, choice: null, signal: false };
  let started = false;
  /** After a no, this load of the page cannot reach Google again. */
  let closed = false;
  /** The page being seen, and the one before it. */
  let page: string | null = null;
  let from: string | null = null;
  const listeners = new Set<() => void>();

  /** Measuring must never get in the way of the page. */
  function quietly(run: (window: Tagged) => void) {
    try {
      const window = browser();
      if (window) run(window as Tagged);
    } catch {}
  }

  const allowed = () => state.id !== null && state.choice === "yes" && !state.signal && !closed;

  function gtag(window: Tagged, ...command: unknown[]) {
    // Google's tag tells commands from other entries because they are an `arguments` object.
    const push: (...command: unknown[]) => void = function () {
      // eslint-disable-next-line prefer-rest-params
      (window.dataLayer ??= []).push(arguments);
    };
    push(...command);
  }

  function start(window: Tagged) {
    if (started) return;
    started = true;
    gtag(window, "consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag(window, "set", {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_title: "Simón Jobs Lite",
      // Only this host, so it is not shared with others of the domain, and it is not renewed on every visit.
      cookie_domain: "none",
      cookie_expires: HALF_A_YEAR,
      cookie_update: false,
      cookie_flags: "SameSite=Lax;Secure",
    });
    place(window);
    gtag(window, "js", new Date());
    gtag(window, "config", state.id, { send_page_view: false });
    const script = window.document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${state.id}`;
    window.document.head.append(script);
  }

  /** Google reads the address by itself unless it is given one. */
  function place(window: Tagged) {
    const { origin, pathname } = window.location;
    gtag(window, "set", {
      page_location: page ?? cleanPage(origin, pathname),
      page_referrer: from ?? cleanReferrer(origin, window.document.referrer),
    });
  }

  function stop(window: Tagged) {
    const { document, location } = window;
    if (started && !closed) {
      closed = true;
      window[`ga-disable-${state.id}`] = true;
      // The tag sends in groups, and `ga-disable` lets the waiting one out. A second policy makes the browser refuse it.
      const policy = document.createElement("meta");
      policy.httpEquiv = "Content-Security-Policy";
      policy.content = "connect-src 'self' data: blob: ws:; img-src 'self' data: blob:";
      document.head.append(policy);
    }
    const hosts = location.hostname.split(".").map((_, i, parts) => `; domain=${parts.slice(i).join(".")}`);
    for (const pair of document.cookie.split(";")) {
      const name = pair.split("=")[0].trim();
      if (!/^_ga(_|$)/.test(name)) continue;
      for (const domain of ["", ...hosts]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }

  function see(window: Tagged) {
    start(window);
    place(window);
    gtag(window, "event", "page_view", {});
  }

  function update(next: Partial<AnalyticsState>) {
    const before = allowed();
    state = { ...state, ...next };
    quietly((window) => {
      if (!allowed()) stop(window);
      else if (!before && page) see(window);
    });
    listeners.forEach((listener) => listener());
  }

  /** The answer may have changed in another tab. */
  function reread() {
    quietly((window) => {
      const saved = window.document.cookie.split(";").map((pair) => pair.trim().split("=")).find(([name]) => name === CHOICE_COOKIE)?.[1];
      if (isChoice(saved) && saved !== state.choice) update({ choice: saved });
    });
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** What the server read for this visit. */
    configure(next: AnalyticsState) {
      state = next;
      if (!state.id) return;
      quietly((window) => {
        if ((window.navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true) state = { ...state, signal: true };
        if (!allowed()) stop(window);
        for (const name of ["visibilitychange", "focusin"]) window.document.addEventListener(name, reread);
      });
    },
    choose(choice: Choice) {
      quietly((window) => {
        window.document.cookie = `${CHOICE_COOKIE}=${choice}; path=/; max-age=${HALF_A_YEAR}; samesite=lax`;
      });
      update({ choice });
    },
    /** The person moved to this page. */
    page(pathname: string) {
      quietly((window) => {
        const next = cleanPage(window.location.origin, pathname);
        if (next === page) return;
        from = page;
        page = next;
        if (allowed()) see(window);
      });
    },
    /** Sends an event of the list in `events.ts`. Without permission, or with anything else, it does nothing. */
    track<E extends EventName>(event: E, ...[params]: EventRest<E>) {
      if (!allowed() || !isEvent(event, params ?? {})) return;
      quietly((window) => {
        start(window);
        gtag(window, "event", event, { ...params });
      });
    },
  };
}
