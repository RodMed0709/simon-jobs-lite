/**
 * The list of people who confirmed their email, as CSV:
 *
 *   USERS_TABLE=<table> npm run --silent users > users.csv
 *   USERS_TABLE=<table> npm run --silent users -- --news > news.csv    only who asked for news
 *
 * It reads the table with the AWS credentials of whoever runs it. The app itself cannot list people.
 */

import { pathToFileURL } from "node:url";
import { DynamoDBClient, paginateScan } from "@aws-sdk/client-dynamodb";

const COLUMNS = ["name", "email", "phone", "lang", "createdAt", "confirmedAt", "newsSince"];

/**
 * People choose their own names, and a cell that starts like a formula runs in a spreadsheet. Where the decimal sign is
 * a comma, Excel splits at semicolons, so what follows one counts as a start too.
 */
function cell(value) {
  const safe = value.replace(/(^|[;,\t\r\n])([\s"']*)(?=[=+\-@＝＋－＠])/g, "$1$2'");
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Oldest first, with the mark that makes Excel read the accents well. */
export function toCsv(people) {
  const rows = [...people].sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return "\ufeff" + [COLUMNS, ...rows.map((person) => COLUMNS.map((column) => person[column] ?? ""))].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

async function main() {
  const table = process.env.USERS_TABLE;
  if (!table) throw new Error("Set USERS_TABLE to the name of the table.");
  const client = new DynamoDBClient({ region: process.env.USERS_REGION || undefined });
  const names = Object.fromEntries(COLUMNS.map((column) => [`#${column}`, column]));
  const people = [];
  const pages = paginateScan({ client }, {
    TableName: table,
    FilterExpression: "begins_with(pk, :user)",
    ProjectionExpression: Object.keys(names).join(", "),
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: { ":user": { S: "user#" } },
  });
  for await (const { Items = [] } of pages) {
    people.push(...Items.map((item) => Object.fromEntries(COLUMNS.map((column) => [column, item[column]?.S]))));
  }
  const chosen = process.argv.includes("--news") ? people.filter((person) => person.newsSince) : people;
  process.stdout.write(toCsv(chosen));
  console.error(`${chosen.length} people. This file has personal data: delete it when you are done.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
