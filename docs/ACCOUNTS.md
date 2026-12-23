# Registration

The page is free. To use their own resume, a person leaves a name and an email and types the six digit code we send. No password. The front page and the sample resume need no account.

**It is off.** Nothing here runs until `ACCOUNTS=on`, and with it off the app behaves as it did before. No AWS resource has been created for it yet.

## Why DynamoDB and Amazon SES

Both ways were compared on 23 December 2026 with the documentation linked below.

| | Amplify Gen 3 backend | DynamoDB and SES (chosen) |
|---|---|---|
| Without a password | Yes, by [link or code](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-passwordless.html) | Yes, by code |
| Emails | [About 100 a day](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-email.html) for the whole AWS account. For more, an SMTP server of your own, so SES anyway | What SES allows the account |
| What it adds to run | Postgres, migrations with row level security, and a local stack that needs Docker | One table like the one we have |
| When nobody uses it | On the free plan it is [paused after 7 days](https://docs.aws.amazon.com/amplify/latest/userguide/backend-capacity.html), and nobody could sign in until somebody resumes it | Always there |
| Cost | [$0 on Basic, $20 a month on Pro](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html) | Cents, see below |

Amplify's own sign-in is the better start for an app that keeps people's data in a database. This one keeps a name and an email. The app is still hosted, configured and given its permissions by Amplify Gen 3.

The rest of the code only knows two small interfaces, `UserStore` ([`store.ts`](../src/lib/users/store.ts)) and `Mailer` ([`mailer.ts`](../src/lib/users/mailer.ts)), each with a local fake.

### Permission to send: the role, not SMTP

| | SMTP credentials | Permission in the app's role (chosen) |
|---|---|---|
| What exists | An IAM user with a password that never expires | Nothing new: Amplify hands out temporary credentials |
| If it leaks | Works from anywhere until somebody notices | Ends by itself in hours |
| What it may do | `ses:SendRawEmail`, any header and attachment the policy does not forbid | `ses:SendEmail` from one address |

The role grants less. The policy allows one action, on one identity, with `ses:FromAddress` equal to one sender ([documentation](https://docs.aws.amazon.com/ses/latest/dg/sending-authorization-policy-examples.html)). It needs `full` permissions mode, which this app already uses for its counters.

## How it works

1. `POST /api/users/code` checks the address, counts the request and sends the code. It never looks up whether the person is registered, so the answer and its timing cannot tell.
2. The browser gets a random challenge in a cookie. The table keeps a keyed hash of challenge, address and code, with no name or email.
3. `POST /api/users/confirm` counts the try and then compares. If it matches, the code is deleted and the person is written, for the first time.
4. The session is 256 random bits in a `__Host-` cookie (HttpOnly, Secure, SameSite=Strict). The table keeps its hash inside the person's own item, so signing out or deleting the account works at once on every device. It lasts 60 days and is replaced on a visit after a week.
5. `/api/import`, `/api/chat` and `/api/translate` ask [`whoAsks`](../src/lib/users/access.ts) before spending anything.

If the browser closes the page while the person reads their email, the text of the file waits in `sessionStorage` and the sign-up opens again where it was.

| Limit | Value |
|---|---|
| A code | 10 minutes, one use, five tries |
| Codes to one inbox | 3 an hour, 6 a day. `a+1@` and `a+2@` count as one |
| Codes asked from one address | 20 a day (`LIMIT_IP_MAIL`) |
| Codes in all | 300 a day (`LIMIT_GLOBAL_MAIL`) |
| Tries from one address | 60 a day (`LIMIT_IP_CONFIRM`) |
| AI for the sample, one address | 60 messages, 6 translations, 1 dollar a day |
| AI for the sample, in all | 5 dollars a day (`GUEST_BUDGET_USD`), taken out of `DAILY_BUDGET_USD` |

## How the server knows it is the sample

It cannot know for sure. The server keeps no resumes, so any mark the browser sends can be copied. Two things make copying it pointless:

- The resume has to look like the sample: at least one of its made-up employers, its school or its email. An ordinary resume does not pass, whatever the request claims.
- Requests with no account pay from a budget apart, small for one address and for the day. Using it up does not touch the people who registered.

We did not add a signed guest pass. Anybody could ask for one, so it would prove nothing, and its limits would be counted by address, as they are now.

## What is still possible

- **Copying a made-up employer into one's own resume** gives a few dozen AI requests a day without registering. Registering is free and gives more. Importing a file always needs an account.
- **Many addresses.** Somebody with a network of machines can use up the day's budget for the sample, or the day's codes, and nobody else could sign up until midnight, Mexico City time. Sessions already open keep working.
- **Blocking one inbox.** Asking six times for somebody else's address leaves that person without new codes for the day, and with up to six unwanted messages. The message has no link and none of the text the stranger typed.
- **Throwaway inboxes.** The list has the best known ones. It is not complete and does not try to be.
- **Guessing.** Five tries for each of six codes a day against one address: 30 in a million.
- **A shared office or school** shares the limits of its address.
- **Job search** (`/api/jobs`) uses no AI and needs no account.

## What has to be created

Each step needs the owner's yes. Nothing here has been done.

1. **Decide the sender's domain.** SES must have it verified in the region of the app. For a new domain, this prints three DKIM records to add to its DNS:

   ```bash
   aws sesv2 create-email-identity --email-identity <domain> --region us-east-1 \
     --query "DkimAttributes.Tokens"
   # For each token, a CNAME: <token>._domainkey.<domain> -> <token>.dkim.amazonses.com
   aws sesv2 get-email-identity --email-identity <domain> --region us-east-1 --query VerificationStatus
   ```

   Add a DMARC record too (`_dmarc.<domain>`, TXT, `v=DMARC1; p=none;`), or Gmail may distrust the messages.

2. **Check that SES is out of the sandbox.** `true` means it can write to anybody:

   ```bash
   aws sesv2 get-account --region us-east-1 --query ProductionAccessEnabled
   ```

3. **Create two tables and one permission per role.** Same stack as before, with one more parameter. It creates `PreviewUsers` and `ProductionUsers`, and lets each role open, write and delete items in its own table and send from `no-reply@<domain>`. Look at the change set before applying it:

   ```bash
   aws cloudformation deploy --stack-name <stack> --template-file infra/app.yaml \
     --parameter-overrides AppName=<app> MailDomain=<domain> --capabilities CAPABILITY_IAM --no-execute-changeset
   # Read it, then run the same command without the last option.
   aws cloudformation describe-stacks --stack-name <stack> --query "Stacks[0].Outputs"
   ```

4. **Complete the privacy notice** and have a lawyer read it. The name, address and email of whoever answers for the data go in variables, never in the repository. Without them production does not turn registration on.

5. **Set the variables in `preview`, deploy, and register with a real inbox.** Then the same with `production`:

   ```bash
   aws amplifygen3 var set USERS_TABLE <PreviewUsersTable> -e preview
   aws amplifygen3 var set MAIL_FROM "Simón Jobs Lite <no-reply@<domain>>" -e preview
   aws amplifygen3 var set PRIVACY_NAME "<name>" -e preview
   aws amplifygen3 var set PRIVACY_ADDRESS "<address>" -e preview
   aws amplifygen3 var set PRIVACY_EMAIL "<email>" -e preview
   aws amplifygen3 var set ACCOUNTS on -e preview
   aws amplifygen3 deploy -e preview
   ```

   `/api/health` answers `"accounts": true` when every setting is there. To go back, set `ACCOUNTS` to `off` and deploy.

   Keep `LIMITS_SECRET` as it is: changing it only voids the codes on their way and the day's counters.

Watch the bounce rate in the SES console during the first weeks. SES can pause an account that sends to many addresses that do not exist, and that would stop every other product that sends from it. To make it less likely, the app refuses domains that do not exist and asks about usual typos.

## Cost

Per month in us-east-1, with prices read on 23 December 2026: SES [$0.10 per 1,000 emails](https://aws.amazon.com/ses/pricing/), DynamoDB [$0.625 per million writes and $0.125 per million reads](https://aws.amazon.com/dynamodb/pricing/on-demand/). Estimate with 1.5 codes, 20 writes and 200 reads per person.

| New people in the month | SES | DynamoDB | Total |
|---|---|---|---|
| 100 | $0.02 | under $0.01 | about $0.02 |
| 1,000 | $0.15 | $0.04 | about $0.20 |
| 10,000 | $1.50 | $0.38 | about $1.90 |

10,000 a month is over 300 codes a day, so `LIMIT_GLOBAL_MAIL` would have to go up. The AI is not included: `DAILY_BUDGET_USD` limits it with or without accounts.

## The list of people

```bash
USERS_TABLE=<ProductionUsersTable> npm run --silent users > users.csv
USERS_TABLE=<ProductionUsersTable> npm run --silent users -- --news > news.csv
```

It uses the AWS credentials of whoever runs it. The app has no page for this and its role cannot list the table. Send news only to the second list, and make a new one each time: people can change their mind.

Point-in-time recovery is off, so a deleted account is gone for good. Turning it on would keep deleted people for up to 35 days, and the privacy notice would have to say so.

## Try it locally

```bash
ACCOUNTS=on npm run dev
```

Accounts live in memory and the code appears in the terminal. No email is sent. The attempts to get around registration are in [`skip.test.ts`](../src/app/api/users/skip.test.ts).
