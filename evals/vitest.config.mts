import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("..", import.meta.url));
process.loadEnvFile(`${root}.env.local`);

/** Real calls to Bedrock, which cost money. `npm test` never runs these: it only looks for *.test.ts. */
export default defineConfig({
  root,
  resolve: { alias: { "@": `${root}src` } },
  test: { include: ["evals/**/*.eval.ts"], testTimeout: 600_000, fileParallelism: false, disableConsoleIntercept: true },
});
