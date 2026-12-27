import { expect, it } from "vitest";
import { toCsv } from "./users.mjs";

it("writes a spreadsheet that runs nothing", () => {
  const csv = toCsv([
    { name: '=HYPERLINK("http://x","y")', email: "b@b.co", lang: "es", createdAt: "2026-12-24", confirmedAt: "2026-12-24" },
    { name: "Ana, Ñúñez", email: "+a@b.co", phone: "+52 222 000 1234", lang: "en", createdAt: "2026-12-23", confirmedAt: "2026-12-25", newsSince: "2026-12-23" },
  ]);
  expect(csv).toBe(
    '\ufeff"name","email","phone","lang","createdAt","confirmedAt","newsSince"\r\n' +
      `"Ana, Ñúñez","'+a@b.co","'+52 222 000 1234","en","2026-12-23","2026-12-25","2026-12-23"\r\n` +
      `"'=HYPERLINK(""http://x"",""y"")","b@b.co","","es","2026-12-24","2026-12-24",""\r\n`,
  );
});

it("runs nothing either where the separator is a semicolon", () => {
  const names = ["Ana;=1+1", 'Ana;"=1+1', "Ana; @SUM(1)", "Ana,-1", "Ana\t+1", "\t=1", "Ana;＝1", ";;=1"];
  for (const name of names) {
    const row = toCsv([{ name, email: "a@b.co" }]).split("\r\n")[1];
    for (const separator of [";", ",", "\t"]) for (const part of row.split(separator)) expect(part, name).not.toMatch(/^["\s]*[=+\-@＝＋－＠]/);
  }
  expect(toCsv([{ name: "Ana-María O'Neil" }])).toContain("\"Ana-María O'Neil\"");
});
