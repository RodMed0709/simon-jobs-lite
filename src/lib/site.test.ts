import { expect, test } from "vitest";
import { isPublicSite, siteOrigin } from "./site";

const at = (host: string) => siteOrigin(new Headers({ host }));

test("the address comes from the visit, and a strange host never reaches the page", () => {
  expect(at("simonjobslite.com")).toBe("https://simonjobslite.com");
  expect(at("localhost:3000")).toBe("http://localhost:3000");
  expect(siteOrigin({ get: () => 'a.com/"><script>' })).toBe("http://localhost:3000");
  expect(siteOrigin({ get: () => null })).toBe("http://localhost:3000");
  for (const broken of ["a:99999", "999.1.1.1"]) expect(at(broken)).toBe("http://localhost:3000");
  expect(isPublicSite(at("x.amplify.app."))).toBe(false);
});

test("only a domain of its own is offered to search engines", () => {
  expect(isPublicSite("https://simonjobslite.com")).toBe(true);
  expect(isPublicSite("https://preview-abc.simon-jobs-lite.amplify.app")).toBe(false);
  expect(isPublicSite("http://localhost:3000")).toBe(false);
  expect(isPublicSite("http://127.0.0.1:3000")).toBe(false);
});
