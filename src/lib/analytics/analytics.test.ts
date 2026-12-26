import { afterEach, beforeEach, describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { createAnalytics } from "./analytics";
import { csp, measurementId } from "./config";
import { isEvent } from "./events";
import { cleanPage, cleanReferrer } from "./urls";

const ID = "G-TEST000000";

/** A browser with a cookie jar that keeps names and values, and a page that takes scripts. */
function browser(at: { pathname?: string; referrer?: string; cookies?: Record<string, string>; gpc?: boolean } = {}) {
  const jar = new Map(Object.entries(at.cookies ?? {}));
  const scripts: string[] = [];
  const policies: string[] = [];
  const heard = new Map<string, () => void>();
  const window = {
    location: { origin: "https://lite.example", hostname: "lite.example", pathname: at.pathname ?? "/", href: "https://lite.example/?name=Ana#x" },
    navigator: { globalPrivacyControl: at.gpc },
    document: {
      referrer: at.referrer ?? "",
      visibilityState: "visible",
      addEventListener: (name: string, run: () => void) => heard.set(name, run),
      createElement: () => ({}),
      head: { append: (tag: { src?: string; content?: string }) => (tag.src ? scripts.push(tag.src) : policies.push(tag.content!)) },
      get cookie() {
        return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
      },
      set cookie(text: string) {
        const [pair, ...options] = text.split(";").map((part) => part.trim());
        const [name, value] = pair.split("=");
        if (options.includes("max-age=0")) jar.delete(name);
        else jar.set(name, value);
      },
    },
  };
  const commands = () => ((window as { dataLayer?: IArguments[] }).dataLayer ?? []).map((entry) => [...entry]);
  const events = () => commands().filter(([command]) => command === "event").map(([, name, params]) => [name, params]);
  return { window: window as unknown as Window, jar, scripts, policies, heard, commands, events };
}

const start = (page: ReturnType<typeof browser>, choice: "yes" | "no" | null = null, id: string | null = ID) => {
  const analytics = createAnalytics(() => page.window);
  analytics.configure({ id, choice, signal: false });
  return analytics;
};

describe("the measurement id", () => {
  it("takes a GA4 id and nothing else", () => {
    expect(measurementId({ GA_MEASUREMENT_ID: ` ${ID} ` })).toBe(ID);
    for (const bad of [undefined, "", "on", "UA-1234-1", "GTM-ABC123", "g-test000000", "G-", "G-ABC'; alert(1)//", "G-ABC DEF123", "G-TEST000000\nG-X"]) {
      expect(measurementId({ GA_MEASUREMENT_ID: bad })).toBeNull();
    }
  });

  it("opens the security policy only when there is one", () => {
    expect(csp(null)).not.toMatch(/google/);
    const open = csp(ID);
    expect(open).toMatch(/script-src [^;]*https:\/\/www\.googletagmanager\.com/);
    expect(open).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
    expect(open).not.toMatch(/doubleclick|googlesyndication|frame-src/);
    expect(csp("anything", true)).toContain("'unsafe-eval'");
    expect(csp(null)).not.toContain("'unsafe-eval'");
  });
});

describe("the headers of every page", () => {
  const read = async () => new Map((await nextConfig.headers!())[0].headers.map(({ key, value }) => [key, value]));
  const before = process.env.GA_MEASUREMENT_ID;
  afterEach(() => {
    if (before === undefined) delete process.env.GA_MEASUREMENT_ID;
    else process.env.GA_MEASUREMENT_ID = before;
  });

  it("keep Google out without an id", async () => {
    delete process.env.GA_MEASUREMENT_ID;
    const headers = await read();
    expect(headers.get("Content-Security-Policy")).not.toMatch(/google/);
    expect(headers.get("Strict-Transport-Security")).toMatch(/^max-age=\d{8}/);
    expect(headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });

  it("let it in with one", async () => {
    process.env.GA_MEASUREMENT_ID = ID;
    expect((await read()).get("Content-Security-Policy")).toMatch(/googletagmanager/);
  });
});

describe("the closed list", () => {
  it("knows the events of the contract", () => {
    expect(isEvent("cv_start", { start: "sample" })).toBe(true);
    expect(isEvent("proposal_accept", {})).toBe(true);
    expect(isEvent("download_done", { format: "docx" })).toBe(true);
    expect(isEvent("simonjobs_click", { place: "after_download" })).toBe(true);
  });

  it("refuses other names, other values, extra keys and missing ones", () => {
    expect(isEvent("purchase", {})).toBe(false);
    expect(isEvent("toString", {})).toBe(false);
    expect(isEvent("cv_start", { start: "Ana Prueba.pdf" })).toBe(false);
    expect(isEvent("cv_start", {})).toBe(false);
    expect(isEvent("proposal_accept", { text: "Led a team" })).toBe(false);
    expect(isEvent("download_click", { format: "pdf", name: "Ana" })).toBe(false);
    expect(isEvent("download_click", { format: ["pdf"] })).toBe(false);
    expect(isEvent("job_match", null)).toBe(false);
  });
});

describe("addresses", () => {
  it("only names our own pages", () => {
    expect(cleanPage("https://lite.example", "/editor")).toBe("https://lite.example/editor");
    expect(cleanPage("https://lite.example", "/editor/")).toBe("https://lite.example/editor");
    expect(cleanPage("https://lite.example", "/ana@example.com")).toBe("https://lite.example/other");
  });

  it("leaves only the site of a referrer", () => {
    expect(cleanReferrer("https://lite.example", "https://search.example/find/ana?q=ana+cv#a")).toBe("https://search.example/");
    expect(cleanReferrer("https://lite.example", "https://lite.example/privacy?name=ana")).toBe("https://lite.example/privacy");
    expect(cleanReferrer("https://lite.example", "https://ana:secret@site.example/x")).toBe("https://site.example/");
    for (const other of ["", "not an address", "android-app://com.mail/ana", "javascript:alert(1)"]) expect(cleanReferrer("https://lite.example", other)).toBe("");
  });
});

describe("permission", () => {
  let page: ReturnType<typeof browser>;
  beforeEach(() => {
    page = browser();
  });

  const nothing = () => {
    expect(page.scripts).toEqual([]);
    expect(page.commands()).toEqual([]);
  };

  it("does nothing until the person accepts", () => {
    const analytics = start(page);
    analytics.page("/");
    analytics.track("cv_start", { start: "file" });
    nothing();
  });

  it("does nothing without an id, even with an old permission", () => {
    const analytics = start(page, "yes", null);
    analytics.page("/");
    analytics.track("proposal_accept");
    analytics.choose("yes");
    nothing();
  });

  it("does nothing after a no, and remembers it", () => {
    const analytics = start(page);
    analytics.page("/");
    analytics.choose("no");
    analytics.track("proposal_accept");
    nothing();
    expect(page.jar.get("simon-lite-analytics")).toBe("no");
  });

  it("takes Global Privacy Control as a no that wins over a yes", () => {
    page = browser({ gpc: true });
    const analytics = start(page, "yes");
    analytics.page("/");
    analytics.choose("yes");
    analytics.track("proposal_accept");
    nothing();
    expect(analytics.get().signal).toBe(true);
  });

  it("loads the tag once after a yes and counts the page being seen", () => {
    const analytics = start(page);
    analytics.page("/");
    analytics.choose("yes");
    analytics.track("cv_start", { start: "scratch" });
    analytics.page("/editor");
    expect(page.scripts).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
    expect(page.jar.get("simon-lite-analytics")).toBe("yes");
    // Google's own switch: left on by the time before the answer, the tag loads and sends nothing.
    expect((page.window as unknown as Record<string, unknown>)[`ga-disable-${ID}`]).not.toBe(true);
    expect(page.events().map(([name]) => name)).toEqual(["page_view", "cv_start", "page_view"]);
    expect(page.events()[1][1]).toEqual({ start: "scratch" });
  });

  it("turns the ads features off before the tag reads anything", () => {
    start(page, "yes").page("/");
    const commands = page.commands();
    expect(commands[0]).toEqual(["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" }]);
    const settings = Object.assign({}, ...commands.filter(([command]) => command === "set").map(([, values]) => values));
    expect(settings).toMatchObject({ allow_google_signals: false, allow_ad_personalization_signals: false, page_title: "Simón Jobs Lite" });
    expect(commands.find(([command]) => command === "config")).toEqual(["config", ID, { send_page_view: false }]);
    expect(commands.findIndex(([command]) => command === "set")).toBeLessThan(commands.findIndex(([command]) => command === "config"));
  });

  it("never sends the query, the hash or the address somebody came from", () => {
    page = browser({ referrer: "https://mail.example/u/ana@example.com?text=hello" });
    const analytics = start(page, "yes");
    analytics.page("/");
    analytics.page("/ana@example.com");
    const sent = JSON.stringify(page.commands());
    expect(sent).not.toMatch(/ana@|Ana|hello|\?name/);
    expect(sent).toContain("https://mail.example/");
    expect(sent).toContain("https://lite.example/other");
  });

  it("stops and erases Google's cookies when the person changes their mind", () => {
    page = browser({ cookies: { _ga: "GA1.1.1", _ga_TEST000000: "GS2", "simon-lite-lang": "es", _gang: "other" } });
    const analytics = start(page, "yes");
    analytics.page("/");
    analytics.choose("no");
    const before = page.commands().length;
    analytics.track("proposal_accept");
    analytics.page("/editor");
    expect(page.commands()).toHaveLength(before);
    expect((page.window as unknown as Record<string, unknown>)[`ga-disable-${ID}`]).toBe(true);
    expect([...page.jar.keys()].sort()).toEqual(["_gang", "simon-lite-analytics", "simon-lite-lang"]);
  });

  it("closes the way to Google after a no, because the tag still sends what it had waiting", () => {
    const analytics = start(page, "yes");
    analytics.page("/");
    expect(page.policies).toEqual([]);
    analytics.choose("no");
    analytics.choose("no");
    expect(page.policies).toHaveLength(1);
    expect(page.policies[0]).toMatch(/connect-src 'self'/);
    expect(page.policies[0]).not.toMatch(/google|https/);
    // That lasts until the page loads again, and so does a new yes.
    const before = page.commands().length;
    analytics.choose("yes");
    analytics.track("proposal_accept");
    expect(page.commands()).toHaveLength(before);
    expect(page.jar.get("simon-lite-analytics")).toBe("yes");
  });

  it("closes nothing when the tag was never loaded", () => {
    start(page).choose("no");
    expect(page.policies).toEqual([]);
  });

  it("erases cookies left from a permission that ran out", () => {
    page = browser({ cookies: { _ga: "GA1.1.1" } });
    start(page);
    expect(page.jar.has("_ga")).toBe(false);
  });

  it("follows a no given in another tab", () => {
    const analytics = start(page, "yes");
    analytics.page("/");
    page.jar.set("simon-lite-analytics", "no");
    page.heard.get("visibilitychange")!();
    expect(analytics.get().choice).toBe("no");
    const before = page.commands().length;
    analytics.track("proposal_accept");
    expect(page.commands()).toHaveLength(before);
  });

  it("drops what is not on the list", () => {
    const analytics = start(page, "yes");
    analytics.page("/");
    const before = page.commands().length;
    const loose = analytics.track as (event: string, params?: unknown) => void;
    loose("cv_start", { start: "Ana.pdf" });
    loose("email", { address: "ana@example.com" });
    loose("proposal_accept", { text: "secret" });
    expect(page.commands()).toHaveLength(before);
  });

  it("never throws, whatever the browser does", () => {
    const broken = createAnalytics(() => {
      throw new Error("no window");
    });
    broken.configure({ id: ID, choice: "yes", signal: false });
    expect(() => broken.page("/")).not.toThrow();
    expect(() => broken.track("proposal_accept")).not.toThrow();
    expect(() => broken.choose("no")).not.toThrow();
    const server = createAnalytics(() => null);
    server.configure({ id: ID, choice: "yes", signal: false });
    expect(() => server.track("proposal_accept")).not.toThrow();
  });
});
