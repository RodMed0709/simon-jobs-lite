# Security

## Report a problem

Use **Security > Report a vulnerability** in this repository on GitHub. It opens a private notice that only the maintainers see. Please don't open a public issue, and don't try anything against the public site: the app runs on your computer with `npm run dev`. Say what happens, how to repeat it and what somebody could do with it.

## What the app protects

| | How | Code and tests |
|---|---|---|
| **The bill** | Before each call the server sets aside the most it can cost, retries included, from the allowance of the address, of its IPv6 /48 and of the day. What was not used goes back only when the model says what it used. If a counter or a setting is missing, the request is refused | `src/lib/limits`, `src/app/api/spend.test.ts` |
| **The sample resume** | A part of each day (`GUEST_BUDGET_USD`) is only for it, so it still answers after other people used up the rest | `src/app/api/spend.test.ts` |
| **The visitor's address** | Only the header that Amplify's CDN writes is read. Those a client can send, such as `X-Forwarded-For`, are ignored. Counters keep a keyed hash that changes every day | `src/lib/limits/ip.ts`, `limits.test.ts` |
| **The routes** | Requests must come from the site itself, in JSON, up to 200 KB counted as they arrive. Errors carry a code and no details | `src/lib/ai/http.ts`, `routes.test.ts` |
| **The resume** | It lives in the browser. The server reads what a request brings and stores none of it. Logs have no text, names, addresses or emails | `routes.test.ts`, `skip.test.ts` |
| **Text written by others** | A resume, a job ad and a chat reach the model as data. If they fool it, the model still can't change anything: it proposes, code checks and the person accepts | [ARCHITECTURE.md](ARCHITECTURE.md) |
| **Links and markup** | React writes all text as text. Links in a download are only `https`, `http` or `mailto`, and links of job ads only go to the site they came from | `src/lib/export/model.ts`, `src/lib/jobs/schema.ts` |
| **Hostile files** | Files are read in the browser, by content and not by name. They are measured while they unpack, and refused if they are too large | `src/lib/import/hostile.test.ts` |
| **Requests to other sites** | Only two addresses, fixed in the code. Redirects are refused, and time and size are limited | `src/lib/jobs/sources.ts` |
| **AWS** | No keys: each environment has a role that can count, call one model and write its logs. With registration on, it can also open items it knows in its own table, without listing them, and send from one address | `infra/app.yaml` |
| **What we install** | Versions fixed by the lock file, no install scripts in CI, actions fixed by commit, and a check for keys in the files and the whole history | `.github/workflows/ci.yml`, `scripts/secrets.mjs` |

## What it does not protect

- **Somebody with many addresses can use up the day.** Four are enough for the common part and five more, posing as the sample, for the part kept for it. The bill stays within the budget, but the AI stops answering until midnight, Mexico City time. Editing and downloading still work. Stopping this takes a firewall that challenges browsers.
- **The server cannot be sure that a resume is the sample.** The mark can be copied. It opens a small part of the budget, never more money for an address.
- **People behind one address share its allowance**, such as an office or a school.
- **The model can be talked into answering about other things.** That costs the person who asks their own allowance.
- **Anybody using the same browser can read the resume** saved in it.
- **The page allows inline scripts**, which Next.js needs to start. The policy blocks scripts from sites that are not on its list, but it would not stop one injected into the page itself.
- **A hostile PDF can still keep its own tab busy** for a while. It does not reach the server.
