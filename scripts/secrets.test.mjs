import { expect, it } from "vitest";
import { secretsIn } from "./secrets.mjs";

// In pieces, so that the check does not find its own test.
const some = (length) => "aB3".repeat(length).slice(0, length);

it.each([
  ["private key", ["-----BEGIN RSA ", "PRIVATE KEY-----"]],
  ["AWS access key", ["AKIA", "ABCDEFGH234567AB"]],
  ["AWS secret key", ["aws_secret_access_key = ", some(40)]],
  ["AWS account number", ["arn:aws:iam::", "123456789012", ":role/x"]],
  ["GitHub token", ["ghp_", some(36)]],
  ["npm token", ["npm_", some(36)]],
  ["AI provider key", ["sk-ant-", some(40)]],
  ["Google key", ["AIza", some(35)]],
  ["Slack token", ["xoxb-", some(20)]],
  ["Stripe key", ["sk_live_", some(24)]],
  ["secret of this app", ["LIMITS_SECRET=", some(64)]],
])("finds a %s", (kind, pieces) => expect(secretsIn(pieces.join(""))).toEqual([kind]));

it.each(["LIMITS_SECRET=", "arn:aws:iam::${AWS::AccountId}:role/x", "openssl rand -hex 32", "task-based-interfaces-for-everybody-in-the-office"])("lets %s pass", (line) =>
  expect(secretsIn(line)).toEqual([]),
);
