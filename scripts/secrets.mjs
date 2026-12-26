/**
 * Looks for keys and account numbers in the files of the repository and in its whole history:
 *
 *   npm run secrets
 *
 * It says where, never what: the output of CI is public too. Something found in the history has to be revoked, because
 * deleting the line does not take it back.
 */

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const KINDS = {
  "private key": /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  "AWS access key": /\b(?:AKIA|ASIA)[A-Z2-7]{16}\b/,
  "AWS secret key": /secret_?access_?key["']?\s*[:=]\s*["']?[A-Za-z0-9/+]{40}(?![A-Za-z0-9/+])/i,
  "AWS account number": /\barn:aws[\w-]*:[\w-]*:[\w-]*:\d{12}:/,
  "GitHub token": /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{50,})/,
  "npm token": /\bnpm_[A-Za-z0-9]{36}\b/,
  "AI provider key": /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/,
  "Google key": /\bAIza[\w-]{35}/,
  "Slack token": /\bxox[abeoprs]-[\w-]{10,}/,
  "Stripe key": /\b(?:[rs]k_live|whsec)_[A-Za-z0-9]{16,}/,
  "secret of this app": /\bLIMITS_SECRET\s*[:=]\s*["']?[A-Za-z0-9+/=_-]{32,}/,
};

export const secretsIn = (line) => Object.keys(KINDS).filter((kind) => KINDS[kind].test(line));

/** Runs git and hands over its output line by line. */
async function read(args, each) {
  const git = spawn("git", args, { stdio: ["ignore", "pipe", "inherit"] });
  const ended = new Promise((done, fail) => git.on("error", fail).on("close", done));
  for await (const line of createInterface({ input: git.stdout, crlfDelay: Infinity })) each(line);
  // `git grep` ends with 1 when it finds nothing.
  const code = await ended;
  if (code !== 0 && !(args[0] === "grep" && code === 1)) throw new Error(`git ${args[0]} ended with ${code}`);
}

async function main() {
  const found = new Set();
  // -I leaves out pictures and videos.
  await read(["grep", "-I", "-n", "--full-name", "-e", "", "--", ":/"], (line) => {
    const [, place, text] = /^(.*?:\d+):(.*)$/.exec(line) ?? [];
    for (const kind of secretsIn(text ?? "")) found.add(`${place}: ${kind}`);
  });
  let commit = "";
  let file = "";
  await read(["log", "-p", "-m", "--no-color", "--no-ext-diff", "--format=commit %h%n%B"], (line) => {
    if (/^commit [0-9a-f]{7,40}$/.test(line)) [commit, file] = [line, "its message"];
    else if (line.startsWith("+++ ")) file = line.slice(4).replace(/^b\//, "");
    else if (!line.startsWith("-")) for (const kind of secretsIn(line)) found.add(`${commit}, ${file}: ${kind}`);
  });
  if (found.size === 0) return console.log("No secrets found.");
  console.error([...found].join("\n"));
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
