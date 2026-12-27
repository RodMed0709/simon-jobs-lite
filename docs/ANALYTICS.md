# Measuring visits

Simón Jobs Lite can count visits and a short list of actions with Google Analytics 4. **It is off** until `GA_MEASUREMENT_ID` is set, and even then nothing from Google loads until the person accepts.

## What is measured

| Event | Value | When |
|---|---|---|
| `page_view` | none | A page is opened |
| `cv_start` | `start`: `file`, `scratch`, `sample` | A resume is opened from the front page |
| `proposal_accept` | none | A change proposed by the AI goes into the resume |
| `job_match` | none | The person asks to adapt the resume to a job ad |
| `download_click` | `format`: `pdf`, `docx` | A format is chosen. The file may still not be made |
| `signup_open` | none | The sign-up opens for the first time in a visit |
| `signup_done` | none | The code is confirmed |
| `download_done` | `format`: `pdf`, `docx` | The file is handed over |
| `download_limit` | none | There are no downloads left |
| `simonjobs_click` | `place`: `home`, `limit`, `after_download` | A link to simonjobs.com.mx is used |

The list is in `src/lib/analytics/events.ts`. TypeScript checks it, and `isEvent` checks it again while running: an event with another name, another value or one key too many is dropped whole. To measure something new, add it there. Values are always from a fixed list, never free text.

```ts
import { track } from "@/lib/analytics";
track("download_done", { format: "pdf" });
track("signup_open");
```

`track` never throws and never waits. Without an id or without permission it does nothing. Actions from before the person accepted are not sent later.

## What is not measured

- The resume, the chat, job ads, names, emails, phone numbers and file names. No event has a place for them.
- The query and the hash of any address. `page_location` is one of our four pages, or `/other`. Of the site a visit came from, only its name is sent. This means **campaign links (`utm_...`) are not measured**.
- Anybody who declined, has not answered, or whose browser sends Global Privacy Control. The numbers are a part of the visits, not all of them.

Google does receive what any request carries: the internet address, the browser and device type, the language and the screen size.

## Permission

- The question is part of the page and pushes it down; it is not on top of anything. It is not in the editor. On phones it comes after the first screen of the front page, so the upload button stays in view.
- The answer is the cookie `simon-lite-analytics`, `yes` or `no`, for 180 days. After that we ask again. The server reads it, so the question does not appear and vanish while the page loads.
- It can be changed in `/privacy#measurement`, linked at the foot of the front page.
- Global Privacy Control counts as a no and wins over an earlier yes. The question is not shown.
- After a no, the `_ga` cookies are erased and `ga-disable-<id>` is set. That was not enough: Google's tag groups its events and sent the waiting group about five seconds later. So the page also adds a second Content-Security-Policy that closes the way to Google until the page loads again. A new yes on that same load starts counting at the next load.

Google's cookies, `_ga` and `_ga_<id>`, last 180 days, are not renewed and belong only to this host. Consent mode has `ad_storage`, `ad_user_data` and `ad_personalization` denied, and `allow_google_signals` and `allow_ad_personalization_signals` are `false`.

## Turning it on

1. In [Google Analytics](https://analytics.google.com), create a property and a **web** data stream for the site. Its measurement ID starts with `G-`.
2. **Turn off what the code cannot.** The tag collects these by itself, with file names, link texts and form names:
   - *Admin > Data streams > (the stream) > Enhanced measurement*: switch **all of it off**. If you keep it, turn off at least *Page changes based on browser history events* (in the advanced settings of *Page views*; it would count pages twice), *File downloads*, *Form interactions*, *Outbound clicks* and *Site search*.
   - *Configure tag settings*, in the same stream: review the automatic event detection there too, and leave user-provided data off.
   - *Admin > Data collection*: Google signals off, user-provided data off.
   - *Redact data*, in the stream: leave the email redaction on.
   - *Admin > Data retention*: 2 months, unless there is a reason for more.
   - Do not link the property to Google Ads.
3. **Look after who can edit the tag.** Google's tag can now carry other tags added from its panel, and they would run in this page. Add none, and give edit access to as few people as possible.
4. Set the variable and **deploy again**:

   ```bash
   aws amplifygen3 var set GA_MEASUREMENT_ID G-XXXXXXXXXX -e preview
   aws amplifygen3 deploy
   ```

   The page reads the variable when it is served, but Next.js fixes the security policy when it builds. With the variable set and no new build, the question appears and the browser blocks Google: nothing is measured. An id that does not look like `G-` and capitals or digits counts as missing.
5. Complete `PRIVACY_NAME`, `PRIVACY_ADDRESS` and `PRIVACY_EMAIL`. Without them the privacy page says it is a draft. Have a lawyer read it. The French, German, Portuguese and Italian texts (`analytics` in `src/i18n`) were written by an AI and nobody has reviewed them.
6. Accept in a private window and check *Reports > Realtime*. In the browser's tools, requests should go to `google-analytics.com`, with no policy errors in the console.

To turn it off, remove the variable and deploy.

## The funnel

First, in *Admin > Custom definitions*, create three event-scoped custom dimensions: `start`, `format` and `place`. They only fill from that day on. In *Admin > Events*, mark `download_done` and `simonjobs_click` as key events.

Then *Explore > Funnel exploration*, as an **open** funnel, because people come back to a resume they already had:

1. `page_view` with page path `/`
2. `cv_start`
3. `proposal_accept` or `job_match`
4. `download_click`
5. `signup_open`
6. `signup_done`
7. `download_done`
8. `simonjobs_click`

- Break it down by `start`. Leave `sample` out to see only people with their own resume: the sample downloads without signing up, so it skips steps 5 and 6. So does whoever is already signed in.
- With `ACCOUNTS` off, steps 5 and 6 do not exist.
- `download_limit` is not a step. Look at it apart, next to `simonjobs_click` with `place` = `limit`.

## The security policy

`csp()` in `src/lib/analytics/config.ts` writes the whole policy, and `next.config.ts` uses it. With an id it adds `www.googletagmanager.com` (script, image, connect), `*.google-analytics.com` (image, connect) and `analytics.google.com` with its subdomains (connect).

[Google's list without ads features](https://developers.google.com/tag-platform/security/guides/csp) asks for all of `*.google.com` in `connect-src`. We open only the Analytics part. In our test the tag used `www.google.com` only as a second try, after `google-analytics.com` was blocked.

The tag still starts with `gtag('config', …)`. Google [deprecated it](https://developers.google.com/tag-platform/gtagjs/reference#config) for new sites in favour of its panel, and says that it keeps working. We keep it because the settings above then live in this repository, where they can be read and tested, and not in a panel.

## Trying it on your computer

```bash
GA_MEASUREMENT_ID=G-0000000000 npm run dev
```

That id is made up. If you accept, the browser does contact Google, so block `google-analytics.com` in the browser's tools.
