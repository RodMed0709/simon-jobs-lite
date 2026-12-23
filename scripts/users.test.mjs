import { expect, it } from "vitest";
import { toCsv } from "./users.mjs";

it("writes a spreadsheet that runs nothing", () => {
  const csv = toCsv([
    { name: '=HYPERLINK("http://x","y")', email: "b@b.co", lang: "es", createdAt: "2026-12-24", confirmedAt: "2026-12-24" },
    { name: "Ana, Ñúñez", email: "+a@b.co", lang: "en", createdAt: "2026-12-23", confirmedAt: "2026-12-25", newsSince: "2026-12-23" },
  ]);
  expect(csv).toBe(
    "\ufeffname,email,lang,createdAt,confirmedAt,newsSince\r\n" +
      "\"Ana, Ñúñez\",'+a@b.co,en,2026-12-23,2026-12-25,2026-12-23\r\n" +
      "\"'=HYPERLINK(\"\"http://x\"\",\"\"y\"\")\",b@b.co,es,2026-12-24,2026-12-24,\r\n",
  );
});
