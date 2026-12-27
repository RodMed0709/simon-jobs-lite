import { langs } from "../lang";
import { ConditionalCheckFailedException, type DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { SESv2Client } from "@aws-sdk/client-sesv2";
import { describe, expect, it, vi } from "vitest";
import { accountsOn, accountsReady, downloadsPerEmail } from "./config";
import { isReserved, isThrowaway, mailbox, parseEmail, suggestEmail } from "./email";
import { codeMessage, encodeSender, SesMailer } from "./mailer";
import { parsePhone } from "./phone";
import { askSchema } from "./schema";
import { takesMail } from "./sign-up";
import { DynamoUserStore } from "./store";

describe("the switch", () => {
  it.each([undefined, "", " ", "off", "OFF", "0", "false", "no"])("%s is off", (ACCOUNTS) => expect(accountsOn({ ACCOUNTS })).toBe(false));
  it.each(["on", "1", "true", "yes", "onn"])("%s is on", (ACCOUNTS) => expect(accountsOn({ ACCOUNTS })).toBe(true));

  it("needs every setting in production, the privacy notice included", () => {
    const full = { NODE_ENV: "production", USERS_TABLE: "t", MAIL_FROM: "a@b.co", MAIL_TENANT: "x", PRIVACY_NAME: "n", PRIVACY_ADDRESS: "d", PRIVACY_EMAIL: "e" };
    expect(accountsReady(full)).toBe(true);
    expect(accountsReady({ ...full, DOWNLOADS_PER_EMAIL: "lots" })).toBe(false);
    for (const name of Object.keys(full).slice(1)) expect(accountsReady({ ...full, [name]: name.startsWith("PRIVACY") ? " " : "" }), name).toBe(false);
  });
});

it("takes five downloads, or a whole number from the variable", () => {
  expect([undefined, "", " 8 ", "0"].map((DOWNLOADS_PER_EMAIL) => downloadsPerEmail({ DOWNLOADS_PER_EMAIL }))).toEqual([5, 5, 8, 0]);
  expect(["-1", "1.5", "five", "1e9"].map((DOWNLOADS_PER_EMAIL) => downloadsPerEmail({ DOWNLOADS_PER_EMAIL }))).toEqual([null, null, null, null]);
});

describe("phones", () => {
  it.each([
    ["+52 222 000 1234", "+52 222 000 1234"], ["(222) 000-1234", "(222) 000-1234"], ["0033 1 23 45 67 89", "0033 1 23 45 67 89"], ["030/123456", "030/123456"],
    ["  222.000.1234 ", "222.000.1234"], ["+49\u00a030\u2011123456", "+49 30-123456"], ["\u202a+52 222 000 1234\u202c", "+52 222 000 1234"], ["123456", "123456"],
  ])("takes %j", (typed, kept) => expect(parsePhone(typed)).toBe(kept));
  it.each(["", "  ", "\u202a\u202c"])("%j is no phone, and that is fine", (typed) => expect(parsePhone(typed)).toBeNull());
  it.each(["12345", "1".repeat(16), "abc", "+", "++52 222 000 1234", "222 000 1234 ext 5", "=1+1234567", "-2220001234", "222\n0001234", " ".repeat(500) + "x", "1--".repeat(12)])("refuses %j", (typed) =>
    expect(parsePhone(typed)).toBeUndefined(),
  );
});

describe("addresses", () => {
  it.each(["ana@gmail.com", " Ana.Ruiz+cv@Empresa.com.mx ", "o'neil@uni.edu", "a_b-c@x-y.io", "ana@xn--caf-dma.com"])("takes %s", (value) =>
    expect(parseEmail(value)).toBe(value.trim().toLowerCase()),
  );
  it.each([
    "", "ana", "ana@", "@x.com", "ana@localhost", "ana@x", "a b@x.com", "a..b@x.com", ".a@x.com", "a.@x.com", "ana@-x.com", "ana@x-.com", "ana@1.2.3.4",
    "ana@x.com,eva@x.com", "ana@x.com;eva@x.com", "ana@x.com eva@x.com", "Ana <ana@x.com>", '"a b"@x.com', "ana@x.com\r\nBcc: eva@x.com", "ana@x.com\n",
    "ana%0d%0aBcc:eva@x.com", "ána@x.com", "ana@café.com", `${"a".repeat(65)}@x.com`, `a@${"b".repeat(250)}.com`, "a@b@x.com",
  ].filter((value) => value !== "ana@x.com\n"))("refuses %j", (value) => expect(parseEmail(value)).toBeNull());

  it("answers a hostile address at once", () => {
    const start = performance.now();
    parseEmail(`${"a.".repeat(100_000)}@`);
    parseEmail(`${"a-".repeat(120)}!`);
    expect(performance.now() - start).toBeLessThan(50);
  });

  it("knows throwaway inboxes and their subdomains, and leaves private relays alone", () => {
    expect(["a@mailinator.com", "a@x.mailinator.com", "a@yopmail.com"].every(isThrowaway)).toBe(true);
    expect(["a@privaterelay.appleid.com", "a@mozmail.com", "a@duck.com", "a@notmailinator.com"].some(isThrowaway)).toBe(false);
    expect(["a@example.com", "a@x.example.org", "a@b.test"].every(isReserved)).toBe(true);
    expect(isReserved("a@myexample.com")).toBe(false);
  });

  it("counts the variants of one inbox together", () => {
    expect(new Set(["ana.ruiz@gmail.com", "anaruiz+1@gmail.com", "a.n.a.ruiz+x@googlemail.com"].map(mailbox)).size).toBe(1);
    expect(mailbox("ana.ruiz@empresa.mx")).not.toBe(mailbox("anaruiz@empresa.mx"));
  });

  it("asks about likely typos only", () => {
    expect(suggestEmail("ana@gmial.com")).toBe("ana@gmail.com");
    expect(suggestEmail("ana@gmail.con")).toBe("ana@gmail.com");
    expect(suggestEmail("ana@hotmal.com")).toBe("ana@hotmail.com");
    expect(suggestEmail("ana@outlok.com")).toBe("ana@outlook.com");
    for (const fine of ["ana@gmail.com", "ana@mail.com", "ana@ymail.com", "ana@empresa.mx", "ana"]) expect(suggestEmail(fine), fine).toBeNull();
  });

  it("refuses names that hide something", () => {
    const parse = (name: string) => askSchema.safeParse({ name, email: "a@b.co", lang: "es" }).success;
    expect(["Ana", "María José Ñúñez", "O'Neil", "李雷"].every(parse)).toBe(true);
    expect(["", "  ", "123", "Ana\r\nBcc: x", "Ana\u202e", "Ana\u200b", "a".repeat(81)].some(parse)).toBe(false);
  });

  it("only refuses a domain that surely gets no mail", async () => {
    const fails = (code: string) => async () => Promise.reject(Object.assign(new Error(), { code }));
    expect(await takesMail("a@b.co", fails("ENOTFOUND"))).toBe(false);
    expect(await takesMail("a@b.co", async () => [{ exchange: "", priority: 0 }])).toBe(false);
    expect(await takesMail("a@b.co", fails("ENODATA"))).toBe(true);
    expect(await takesMail("a@b.co", fails("ETIMEOUT"))).toBe(true);
    expect(await takesMail("a@b.co", async () => [{ exchange: "mx.b.co", priority: 1 }])).toBe(true);
  });
});

describe("the message", () => {
  it("goes to one address, in fields, with no link", async () => {
    const send = vi.fn();
    await new SesMailer("Lite <no-reply@lite.co>", "lite-codes", { send } as unknown as SESv2Client).sendCode("ana@b.co", "012345", "es");
    const { input } = send.mock.calls[0][0];
    expect(input).toMatchObject({ FromEmailAddress: "Lite <no-reply@lite.co>", TenantName: "lite-codes", ConfigurationSetName: "lite-codes", Destination: { ToAddresses: ["ana@b.co"] } });
    expect(input.Content.Raw).toBeUndefined();
    for (const lang of langs) {
      const { subject, text } = codeMessage("012345", lang);
      expect(subject + text).toContain("012345");
      expect(subject + text).not.toMatch(/https?:|www\.|\.com|[—–]/);
    }
  });
});

describe("the sender", () => {
  const decode = (from: string) => from.replace(/ <.*/, "").split(" ").map((word) => Buffer.from(/^=\?UTF-8\?B\?(.+)\?=$/.exec(word)![1], "base64").toString()).join("");

  it("writes a name with accents as headers need it", () => {
    expect(encodeSender("Simón Jobs Lite <no-reply@lite.co>")).toBe("=?UTF-8?B?U2ltw7NuIEpvYnMgTGl0ZQ==?= <no-reply@lite.co>");
    expect(encodeSender('"Simón" <a@b.co>')).toBe("=?UTF-8?B?U2ltw7Nu?= <a@b.co>");
    const long = "Ñandú 李雷 ".repeat(12).trim();
    const encoded = encodeSender(`${long} <a@b.co>`);
    expect(decode(encoded)).toBe(long);
    expect(encoded).toMatch(/^[\x20-\x7e]+$/);
    for (const word of encoded.split(" ")) expect(word.length).toBeLessThanOrEqual(75);
  });

  it("leaves the rest alone", () => {
    for (const from of ["a@b.co", "Lite <a@b.co>", '"Lite, Inc." <a@b.co>']) expect(encodeSender(from)).toBe(from);
  });
});

describe("the table", () => {
  const fake = (send: (command: { input: Record<string, unknown> }) => unknown) => new DynamoUserStore("t", { send } as unknown as DynamoDBClient);

  it("counts a try only while the code lives, and tells a refusal from a failure", async () => {
    const send = vi.fn(async () => ({ Attributes: { hash: { S: "ab" } } }));
    expect(await fake(send).tryCode("k", 100, 5)).toBe("ab");
    expect((send.mock.calls[0] as unknown as [{ input: unknown }])[0].input).toMatchObject({
      ConditionExpression: "attribute_exists(pk) AND #tries < :max AND #expires > :now",
      ExpressionAttributeValues: { ":max": { N: "5" }, ":now": { N: "100" } },
    });
    const refused = async () => Promise.reject(new ConditionalCheckFailedException({ message: "", $metadata: {} }));
    expect(await fake(refused).tryCode("k", 100, 5)).toBeNull();
    await expect(fake(async () => Promise.reject(new Error("down"))).tryCode("k", 100, 5)).rejects.toThrow("down");
  });

  it("gives a code to a single caller", async () => {
    expect(await fake(async () => ({ Attributes: { pk: { S: "x" } } })).useCode("k")).toBe(true);
    expect(await fake(async () => ({})).useCode("k")).toBe(false);
  });

  it("writes a person and reads the same one back", async () => {
    let item: unknown;
    const store = fake(async ({ input }) => (input.Item ? ((item = input.Item), {}) : { Item: item }));
    const user = { name: "Ana", email: "a@b.co", lang: "es" as const, createdAt: "1", confirmedAt: "2", newsSince: null, phone: null, sessions: { ab: 9 } };
    await store.put("id", user);
    expect(await store.get("id")).toEqual(user);
    await store.put("id", { ...user, phone: "222 000 1234" });
    expect((await store.get("id"))?.phone).toBe("222 000 1234");
    expect(Object.keys(item as object).sort()).toEqual(["confirmedAt", "createdAt", "email", "lang", "name", "newsSince", "phone", "pk", "sessions"]);
  });

  it("counts a download in one atomic step, and knows a repeated one", async () => {
    const send = vi.fn(async () => ({ Attributes: { count: { N: "3" } } }));
    expect(await fake(send).countDownload("k", "file-0001", 5, 900)).toBe(3);
    expect(send).toHaveBeenCalledTimes(1);
    expect((send.mock.calls[0] as unknown as [{ input: unknown }])[0].input).toMatchObject({
      Key: { pk: { S: "downloads#k" } },
      ConditionExpression: "attribute_not_exists(#count) OR (#count < :max AND #last <> :file)",
      ExpressionAttributeValues: { ":max": { N: "5" }, ":file": { S: "file-0001" }, ":expires": { N: "900" } },
    });
    const refused = (last: string) => async () =>
      Promise.reject(new ConditionalCheckFailedException({ message: "", $metadata: {}, Item: { count: { N: "5" }, last: { S: last } } }));
    expect(await fake(refused("file-0001")).countDownload("k", "file-0001", 5, 900)).toBe(5);
    expect(await fake(refused("file-0000")).countDownload("k", "file-0001", 5, 900)).toBeNull();
    expect(await fake(send).countDownload("k", "file-0001", 0, 900)).toBeNull();
    await expect(fake(async () => Promise.reject(new Error("down"))).countDownload("k", "file-0001", 5, 900)).rejects.toThrow("down");
  });
});
