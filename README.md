# Simón Jobs Lite

[![CI](https://github.com/RodMed0709/simon-jobs-lite/actions/workflows/ci.yml/badge.svg)](https://github.com/RodMed0709/simon-jobs-lite/actions/workflows/ci.yml)

Update your resume (CV) by chatting. Tell the pencil what changed at work, read its proposal next to the text you already had, and accept or reject it. Then download a PDF or a Word file. It is free and open to use. Where registration is on, downloading your own resume asks for a name and an email, with five downloads per address; the sample downloads without any of that.

**Try it:** https://simonjobslite.com ("Try it with a sample resume" opens a made-up resume without calling the AI)

![The page stops a made-up figure, the person accepts a promotion, has a rough line written well, finds a job that fits and matches the resume to it, tries other templates and sees where each change came from](docs/demo.gif)

<sub>Recorded on a real deployment. Playback is faster than real time, most of all while the AI answers. The person, the photo and the jobs are made up.</sub>

| Find jobs that fit | Jot it down, make it shine | Templates, photo and six languages |
|---|---|---|
| ![A list of jobs that says why each one fits, and a resume matched to one of them](docs/jobs.gif) | ![A line jotted down with a typo comes back well written with the same facts, and a section is dragged to the top](docs/edit.gif) | ![Four templates, a photo that is zoomed and placed, and the resume in Spanish](docs/looks.gif) |

It is for people whose resume is out of date and who find it hard to write about their own work. The page and the resume work in six languages: Spanish, English, French, German, Portuguese (Brazil) and Italian. Each is chosen on its own, so a page in French can hold a resume in German.

## Try it in 2 minutes

1. Open https://simonjobslite.com and choose **Try it with a sample resume**. No file and no account, not even to download it.
2. The first card shows a version the page stopped, because it said "cut cloud costs by 25%" and nobody gave that figure. The sample's talk is written by us; the check that finds the figure is the real one. Accept the good proposal below it.
3. Write "put skills before experience" or "add a Volunteering section". From here on the AI answers.
4. Choose **Find jobs for me**, open one and match your resume to it. Or choose **Match a job post** and paste any ad. What you don't have is never written as if you did.
5. Open **Download resume**, then **See what changed**: each change next to the words of yours it came from.

## Online with one command: AWS Amplify Gen 3

![A terminal runs aws amplifygen3 deploy and the site is online 42 seconds later](docs/amplify-deploy.gif)

<sub>A real deploy of this repository, 42 seconds from the command to a page that answers. Played 7 times faster, with some output lines left out.</sub>

The first deploy and the public site at its own address happened on the same day, with 28 deploys in all. This is all the Amplify configuration in the repository ([`amplify.jsonc`](amplify.jsonc)):

```json
{
  "name": "simon-jobs-lite",
  "env": { "production": {}, "preview": {} },
  "deploy": {
    "install": "npm ci",
    "build": "npx @aws-amplifygen3/adapter-nextjs@1.1.1",
    "output_directory": ".amplify"
  }
}
```

| Amplify does | How this app uses it |
|---|---|
| Hosting and server code | The Next.js pages and the three AI routes, with answers streamed as they are written |
| Environments | `preview` to try each version and `production` for the public site, each with its own variables and role |
| Variables and secrets | Daily limits can change without touching code; the hashing secret is never in the repository |
| Managed firewall and HTTPS | On by default in both environments |
| Custom domain | simonjobslite.com, with its certificate |
| Address of the visitor | Amplify's CDN sets it, so the daily limits can't be dodged with a forged header |

The AI is Claude on Amazon Bedrock, called with the environment's role: there is no API key anywhere. The daily counters live in DynamoDB. We looked at Amplify's own database for them, but on the free plan it pauses after a week without use, and then the chat would stop answering.

To put up your own copy, see [Deploy your own](#deploy-your-own).

## Why it doesn't make things up

Language models like to improve a resume by adding to it. Here the model cannot edit anything, and plain code checks what it proposes.

1. **The model only proposes.** In the chat it has four tools. Three show advice cards ([`advice.ts`](src/lib/ai/advice.ts)). Only `proposeChanges` deals with edits, and it returns a list of typed operations ([`proposal.ts`](src/lib/cv/proposal.ts)). None of them writes to the resume.
2. **The server refuses bad proposals** ([`proposal-rules.ts`](src/lib/ai/proposal-rules.ts)): placeholders, percentages and years nobody gave, and verbs that claim more than the person did. "Helped train 3 people" may not come back as "Trained 3 people". When only one line goes too far, the code puts the original line back and keeps the rest. Otherwise the model gets the reason and one chance to correct it. Translations go through the same check ([`wording.ts`](src/lib/ai/wording.ts)).
   The same goes for a rewrite that drops "every day", "only", "part of", "without" or a figure ([`sense.ts`](src/lib/ai/sense.ts)).
3. **The browser compares every fact with its source** ([`verify/`](src/lib/verify)). Figures, dates, employers, titles and contact details must appear in the uploaded file, in what the person wrote, or among the values they confirmed. The card lists what has no source, and also what the change would delete ([`review.ts`](src/lib/state/review.ts)).
4. **Nothing goes missing in silence.** Lines of the uploaded file that did not fit in the resume are listed so the person can add them ([`omitted.ts`](src/lib/state/omitted.ts)).
5. **The person decides.** Accepting applies every operation or none ([`operations.ts`](src/lib/cv/operations.ts)), and there is undo. A fact without a source stays marked on the page until someone confirms or removes it, and the app warns again before the download.

Steps 2 to 4 use no AI, so they give the same answer every time and can be tested. When a first version is refused over a fact, the card says what it was and why.

How often does it work? 60 real requests on 23 December 2026, in Spanish and English, with resumes full of words that are easy to lose:

| | |
|---|---|
| The model changed the meaning | 17 of 60 |
| Stopped by the code | 16 |
| Reached the person | 1: "over 5 years of retail experience", which nobody said. Refused since then |

Details, false alarms and the other tests are in [`evals/`](evals/README.md).

## Advice

Three buttons sit above the chat once the resume has something in it.

- **What's next for my career?** Two or three directions based on what the person has done, what they are missing and what to learn. The AI has no internet and the card says so. Links are plain searches built by the code.
- **What should I improve?** Three to five recommendations for that resume, each with a button that starts it.
- **Find jobs for me.** A list of current remote jobs from [Himalayas](https://himalayas.app) and [Jobicy](https://jobicy.com), ordered in the browser by what the resume shares with each one. No AI takes part, and every job says why it is there. Sources, terms and what it does not cover: [docs/JOBS.md](docs/JOBS.md).
- **Match a job post.** The card shows what the post asks for, with the line of the resume that proves each point, and a proposal follows. The post travels as data written by somebody else: it backs no fact. Code checks that every quoted line exists, and tools, certificates or figures of the post stay out of the resume unless the person says they have them ([`src/lib/advice`](src/lib/advice)).

## How it fits together

```mermaid
flowchart LR
  subgraph B[Browser]
    F[PDF or DOCX] -->|text only| UI[Editor and chat]
    UI <--> LS[(localStorage: resume and chat)]
    UI --> V[Verifier]
    UI --> X[PDF and DOCX export]
  end
  subgraph A[AWS Amplify Gen 3]
    API[Next.js routes: chat, import, translate]
  end
  UI -->|resume text and messages| API
  API -->|proposal| UI
  API --> D[(DynamoDB: daily counters)]
  API --> M[Amazon Bedrock: Claude Haiku 4.5]
```

Files are read and created in the browser. The server keeps no resumes.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the folder map, one message followed file by file, and how to add a style, a language or an operation.

## Run it locally

You need Node.js 22 or later.

```bash
git clone https://github.com/RodMed0709/simon-jobs-lite.git simon-jobs-lite
cd simon-jobs-lite
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Without AWS credentials you can open the example, write a resume by hand and download it.

Chat, file import and translation call Amazon Bedrock and cost money. They use the standard AWS credential chain, so sign in with the AWS CLI (and set `AWS_PROFILE` if you use one) before `npm run dev`. That identity needs `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` for the model in `AI_MODEL_ID`. Usage is counted in memory while you develop, so you don't need a DynamoDB table.

### Environment variables

| Name | What it is for |
|---|---|
| `BEDROCK_REGION` | Region for Bedrock. Required for AI. |
| `AI_MODEL_ID` | Model or inference profile. Used when `BEDROCK_MODEL_ID` is empty. |
| `BEDROCK_MODEL_ID` | Set by Amplify when its Bedrock integration pins a model. |
| `LIMITS_TABLE` | DynamoDB table for the counters. Required in production. |
| `LIMITS_SECRET` | Secret of 32 characters or more, used to hash IP addresses. Required in production. |
| `LIMITS_REGION` | Region of that table, if it is not the default one. |
| `DAILY_BUDGET_USD`, `IP_BUDGET_USD` | Most dollars of AI per day, for the whole site (15) and for one address (3). The highest possible cost is set aside before each call, so the day cannot go over. `GUEST_BUDGET_USD` (5) is the part of the day that only the sample resume can use. Prices are in `src/lib/limits/cost.ts`. |
| `LIMIT_IP_CHAT`, `LIMIT_IP_IMPORT`, `LIMIT_IP_TRANSLATE` | Daily requests per address. Optional. |
| `LIMIT_GLOBAL_CHAT`, `LIMIT_GLOBAL_IMPORT`, `LIMIT_GLOBAL_TRANSLATE` | Daily requests for the whole site. Optional. |
| `GA_MEASUREMENT_ID` | Google Analytics 4 id. Off by default. With it, each person is asked first. See [docs/ANALYTICS.md](docs/ANALYTICS.md). |
| `ACCOUNTS` | `on` asks people to confirm an email before downloading their own resume. Off by default. It needs the settings in [docs/ACCOUNTS.md](docs/ACCOUNTS.md). |
| `ALLOWED_ORIGINS` | Other origins that may call the API, separated by commas. Optional. |

In production, the app refuses AI requests if the table or the secret is missing. An open page with no limits could run up a large bill.

## Deploy your own

You need AWS CLI v2 with the `amplifygen3` commands, and access to the model in Bedrock.

1. Put your app's name in `name` in [`amplify.jsonc`](amplify.jsonc).
2. Create the table and the two roles, described in [`infra/app.yaml`](infra/app.yaml), and note its three outputs:

   ```bash
   aws cloudformation deploy --stack-name my-app --template-file infra/app.yaml \
     --parameter-overrides AppName=my-app --capabilities CAPABILITY_IAM
   aws cloudformation describe-stacks --stack-name my-app --query "Stacks[0].Outputs"
   ```

3. Create the app and give it its role. DynamoDB has no built-in Amplify integration, so the server code uses the whole role (`full`), which is why that role can do so little:

   ```bash
   aws amplifygen3 create --role-permissions-mode full
   aws amplifygen3 env edit --env preview --role-arn <PreviewRoleArn>
   ```

4. Set the variables and deploy:

   ```bash
   aws amplifygen3 var set LIMITS_TABLE <LimitsTable> -e preview
   aws amplifygen3 var set BEDROCK_REGION us-east-1 -e preview
   aws amplifygen3 var set AI_MODEL_ID us.anthropic.claude-haiku-4-5-20251001-v1:0 -e preview
   openssl rand -hex 32 | aws amplifygen3 var set LIMITS_SECRET --secret -e preview
   aws amplifygen3 deploy
   ```

For the public site, repeat the last step with `production`, and give that environment its role and the same permissions mode first. Without `full` the counters fail and every AI request is refused:

   ```bash
   aws amplifygen3 env edit --env production --role-arn <ProductionRoleArn> --role-permissions-mode full
   aws amplifygen3 deploy -e production
   ```

## Tests

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

The tests never call Bedrock. [`evals`](evals/README.md) does: it has 60 real requests that measure whether the meaning survives, with the results, failures included. The verifier has [its own tests](src/lib/verify/verify.test.ts) and [a second set of made-up resumes](src/lib/verify/second-set.test.ts), written afterwards, with both invented facts and honest rewrites. The rules about inflated verbs are in [`inflation.test.ts`](src/lib/ai/inflation.test.ts).

## Privacy

- The resume and the chat are saved in this browser's `localStorage`. "Erase my resume" removes them.
- The uploaded file never leaves the device. Its text goes to the server and to Amazon Bedrock to be sorted into sections. Chat sends the resume and the conversation, and translation sends the resume.
- The photo never leaves the browser, not even for the AI.
- A job search sends up to three job titles and a country to our server, which asks Himalayas and Jobicy. The person sees and edits those words first.
- The app's own logs hold token counts and error names, not resume text.
- The counters use a keyed hash of the IP address that changes every day.
- Google Analytics is on at simonjobslite.com and off in any copy that sets no id. It loads only for people who accept, and it never receives resume text, chat, job ads, names or emails: [docs/ANALYTICS.md](docs/ANALYTICS.md).
- Registration is on at simonjobslite.com and off by default in any other copy. With it, people sign up only to download their own resume, up to five times. The server keeps a name, an email, a phone if they give one, three dates, the page language and hashed sessions, and people can delete all of it from their account page. What stays for 12 months after the last download is the number of downloads, under a keyed hash of the email. News and offers, those of Simón Jobs included, go only to who ticks a box that comes unticked. The resume is not sent to sign up or to download. The sample resume stays open to everybody. How it works, and what it does not prevent: [docs/ACCOUNTS.md](docs/ACCOUNTS.md).

## Known limits

- It can't read scans, photos or old `.doc` files. It takes PDFs with text and `.docx`, up to 5 MB.
- The Word file is not identical to the PDF. Each has its own layout code.
- The verifier looks for values, not context. A real figure moved to the wrong job passes, and so does a number the person mentioned only to deny it.
- Words of a job post are compared as written. If the post is in another language than the resume, a requirement translated by the model can get past the server; the card still warns about skills nobody mentioned.
- A job post typed as a normal message, after telling the page it isn't one, counts as the person's words.
- In a job match the code can tell a tool or a figure from the post, but not a vague exaggeration such as "office tools" for somebody who only listed Word.
- The career ideas come from the model's general knowledge. Nobody checks that a course or certification exists.
- The check on lost words ("every day", "only", "without") and the one on inflated verbs work from word lists too, and a reworded version they don't know is put back as it was.
- The check on inflated verbs works from word lists. It will miss verbs that are not on them.
- French, German, Portuguese and Italian came later, and some checks are weaker there. Figures, dates, names, e-mails and phones are checked as in Spanish and English. The lists of verbs that claim authority and of small words such as "only" are shorter, and words that mean something else in another language are left out: "chef" alone in French, "leite" in German (milk in Portuguese), "due" and "sei" as numbers in Italian. In German every noun has a capital, so a tool the page does not know is not told apart from a plain noun.
- A translated text that comes back as it was is asked for again, and counted for the person if it stays. One or two words, such as a skill, may stay in the old language without a warning.
- The resume lives in one browser. Clear its data and the resume is gone, so download a copy.

## Where it comes from

The idea comes from a feature of [Simón Jobs](https://simonjobs.com.mx), a separate product by the same author that helps people fill in job applications. This app was written separately and from scratch for the AWS "Amplify your Ideas" competition, using Claude Code and the `aws-amplify` skill.

## License

[Apache 2.0](LICENSE), pencil included. The fonts in `public/fonts` keep their own licenses. The names "Simón Jobs" and "Simón Jobs Lite" are not licensed, so give your version another name. See [TRADEMARKS.md](TRADEMARKS.md).
