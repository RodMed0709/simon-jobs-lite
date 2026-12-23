# Finding jobs

"Find jobs for me" lists current openings that fit the resume. Choosing one starts the same comparison as pasting its text. No AI takes part until then.

1. `lib/jobs/profile.ts` (browser) takes job titles, skills, seniority and country from the resume. Only up to three titles and the country are sent, and the person sees and edits both. The skills never leave the browser.
2. `/api/jobs` checks the origin, the words and a daily limit of its own (`LIMIT_IP_JOBS`, `LIMIT_GLOBAL_JOBS`), which takes nothing from the AI budget.
3. `lib/jobs/sources.ts` asks each site at a fixed address, with no redirects, 8 seconds and 3 MB at most. Ads become plain text. Links must be https and lead to the site the job came from.
4. `lib/jobs/search.ts` keeps answers for 3 hours in the memory of each server process. A site that fails rests for a minute, and the other one still answers.
5. `lib/jobs/rank.ts` (browser) orders the openings: same trade, then shared skills, seniority and date. It shows the reasons, not a score.

An ad is written by a stranger. It travels as a job ad (`data-ask`), so the rules in [ARCHITECTURE.md](ARCHITECTURE.md#follow-a-job-ad) apply: it backs nothing and gives no orders.

## Sources

Read on 23 December 2026, on each site. Neither needs a key.

| | Himalayas | Jobicy |
|---|---|---|
| Address | `https://himalayas.app/jobs/api/search` | `https://jobicy.com/api/jobs` |
| Documentation | https://himalayas.app/api | https://jobicy.com/jobs-rss-feed |
| Terms | https://himalayas.app/terms, clauses 30A and 113 | https://jobicy.com/terms-and-conditions, section 4.7, and "Fair use" in the documentation |
| Allows | Personal and commercial use, showing the jobs in your own site or app, without asking first | Storing, showing and integrating the jobs in personal and commercial products, matching and AI processing included |
| Asks for | The `applicationLink` unchanged, a visible link that names Himalayas, jobs only on sites you operate, expired jobs removed | Credit to Jobicy, links to the job on Jobicy, closed jobs not shown as open |
| Forbids | Passing the jobs on to job boards, aggregators, Google Jobs or LinkedIn Jobs | Passing the jobs off as your own, spam and misleading job databases |
| Limits | Lower without a key than the 60 a minute it gives with one; the exact figure is not published. It asks to cache | 30 requests a second per address. It asks to cache |

Himalayas' terms do not mention AI. When somebody chooses a job, its text goes to the model on Amazon Bedrock to be compared with the resume. We read that as use inside our own app, not as passing jobs on to another site.

## Sources we left out

| Source | Why |
|---|---|
| Arbeitnow | Its API asks commercial users to agree on a fee, and its general terms forbid public display. Unclear |
| Remotive | Allowed with a link back, but the public feed had 12 jobs that day |
| Remote OK | Allowed with a link back. Not needed: more remote jobs of the same kinds |
| The Muse | The public API address answers 404 and its documentation is gone |
| Greenhouse, Lever, Ashby | We read only Greenhouse's documentation. It describes the public boards but does not say that others may show the jobs |

## What it covers

Remote jobs only, most of them with ads in English. Tried with made-up resumes on 23 December 2026:

| Resume | Result |
|---|---|
| Software, sales | Good: dozens of openings that share skills |
| Accountant (Monterrey) | Good: 25 open to Mexico |
| Nurse (Mérida) | Some: 6 open to Mexico, all remote (telephone care, case management). No hospital jobs |
| Teacher (Oaxaca) | Weak: 15 open to Mexico, mostly language teaching online. Mathematics appears for other countries |
| Academic (Nebraska) | Weak: online teaching posts. Hardly any research posts, and the field is not taken into account |
| Cook (Guadalajara) | Nothing. The page says so and suggests what to try |
