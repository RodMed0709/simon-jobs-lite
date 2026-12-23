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
4. The session is 256 random bits in a `__Host-` cookie (HttpOnly, Secure, SameSite=Strict). The table keeps its hash inside the person's own item, so deleting the account closes every device at once. Signing out closes only the browser where it is done, and a copy of its cookie stops working too. It lasts 60 days and is replaced on a visit after a week.
5. `/api/import`, `/api/chat` and `/api/translate` ask [`whoAsks`](../src/lib/users/access.ts) before spending anything.

If the browser closes the page while the person reads their email, the text of the file waits in `sessionStorage` and the sign-up opens again where it was.

| Limit | Value |
|---|---|
| A code | 10 minutes, one use, five tries |
| Codes to one inbox | 3 an hour, 6 a day. `a+1@` and `a+2@` count as one |
| Codes asked from one address | 20 a day (`LIMIT_IP_MAIL`) |
| Codes nobody has typed back | 5 a day from one address, 8 from one IPv6 /48, 20 in all |
| Codes in all | 100 a day (`LIMIT_GLOBAL_MAIL`) |
| Tries from one address | 60 a day (`LIMIT_IP_CONFIRM`) |
| AI for the sample, one address | 60 messages, 6 translations, 1 dollar a day. One IPv6 /48: 1.50 dollars |
| AI for the sample, in all | 5 dollars a day (`GUEST_BUDGET_USD`), taken out of `DAILY_BUDGET_USD` |

## Codes to inboxes that do not exist

Amazon SES [reviews an account](https://repost.aws/knowledge-center/ses-resolve-account-review-pause) at 5% of bounces or 0.1% of complaints, and may pause it at 10% or 0.5%. A pause stops everything the AWS account sends, other products included. A stranger could cause it by asking for codes for made-up addresses, so there are three layers:

1. **The app stops by itself.** A code nobody types back may be a bounce. After 20 of them in a day no more go out until midnight, Mexico City time. Each code typed back makes room for two more, so a day with real people grows up to `LIMIT_GLOBAL_MAIL`. This needs nothing in AWS. The log says `codes_stopped`, with the reason.
2. **SES drops what looks made up.** The template turns on [Auto Validation](https://docs.aws.amazon.com/ses/latest/dg/email-validation-auto.html) for these messages. What it drops does not count in the bounce rate of the account. At its MEDIUM threshold a real inbox may be dropped now and then, and that person gets no code.
3. **SES pauses only this app.** The messages go through a [tenant](https://docs.aws.amazon.com/ses/latest/dg/tenants.html) of their own with the `strict` policy: SES measures its bounces and complaints apart and pauses it at the first warning. The role cannot send outside that tenant. Two limits, from the same page: some warnings need a minimum volume before they fire, and what a tenant sends still affects the reputation of the account.

To resume after a pause, find out why first, then:

```bash
aws sesv2 get-tenant --tenant-name <app>-codes --region us-east-1
aws sesv2 update-reputation-entity-customer-managed-status --reputation-entity-type RESOURCE \
  --reputation-entity-reference <ARN of the tenant> --sending-status REINSTATED --region us-east-1
```

**The alarm.** With `AlertEmail`, the template also creates an SNS topic and two CloudWatch alarms on the rates of the whole account, `Reputation.BounceRate` at 2% and `Reputation.ComplaintRate` at 0.05%. The address has to accept the message SNS sends it, or it hears nothing. The alarms warn. What stops the sending is the first and third layers. To stop it by hand, use the last command with `DISABLED`, or set `ACCOUNTS` to `off` and deploy.

**What we looked at and left out**, with prices of 23 December 2026:

| | Cost | Why not |
|---|---|---|
| [SES validation API](https://docs.aws.amazon.com/ses/latest/dg/email-validation.html), asked before each code | $0.01 per address, $1 a day at 100 codes | Auto Validation checks the same with no code and no charge on the Essentials plan |
| [AWS WAF Challenge](https://docs.aws.amazon.com/waf/latest/developerguide/waf-captcha-and-challenge.html), a silent check of the browser | [$20 a month](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html), because a custom firewall needs the Pro plan of Amplify | The best next step if somebody attacks: it makes scripts expensive. It does not stop a person, or a script that drives a real browser |

## How the server knows it is the sample

It cannot know for sure. The server keeps no resumes, so any mark the browser sends can be copied. Two things make copying it pointless:

- The resume has to look like the sample: at least one of its made-up employers, its school or its email. An ordinary resume does not pass, whatever the request claims.
- Requests with no account pay from a budget apart, small for one address and for the day. Using it up does not touch the people who registered.

We did not add a signed guest pass. Anybody could ask for one, so it would prove nothing, and its limits would be counted by address, as they are now.

## What is still possible

- **Copying a made-up employer into one's own resume** gives a few dozen AI requests a day without registering. Registering is free and gives more. Importing a file always needs an account.
- **A resume typed only as a chat message**, with the sample untouched next to it, passes as a guest and pays from the guest budget. We accept it: the message is free text, and guessing what it holds would block real questions.
- **Closing the sign-up for a day.** Four addresses that ask for codes and never type them back are enough, and nobody else can sign up until midnight, Mexico City time. We prefer that to a pause of the whole SES account. Sessions already open and the sample keep working.
- **Many addresses** can also use up the day's budget for the sample.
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

3. **Create two tables and one permission per role.** Same stack as before, with one more parameter. It creates `PreviewUsers` and `ProductionUsers`, the SES tenant with its configuration set, and the alarms. It lets each role open, write and delete items in its own table, and send from `no-reply@<domain>` through that tenant. While the tenant exists, SES does not let anybody delete the domain it uses. Look at the change set before applying it:

   ```bash
   aws cloudformation deploy --stack-name <stack> --template-file infra/app.yaml \
     --parameter-overrides AppName=<app> MailDomain=<domain> AlertEmail=<email> --capabilities CAPABILITY_IAM --no-execute-changeset
   # Read it, then run the same command without the last option.
   aws cloudformation describe-stacks --stack-name <stack> --query "Stacks[0].Outputs"
   ```

4. **Complete the privacy notice** and have a lawyer read it. The Spanish text is the one that counts, and each translation says so. **The French, German, Portuguese and Italian translations were written by an AI and no person has reviewed them.** Somebody who reads each language well has to compare them with the Spanish one (`notice` in `src/i18n`) before `ACCOUNTS=on`. The name, address and email of whoever answers for the data go in variables, never in the repository. Without them production does not turn registration on.

5. **Set the variables in `preview`, deploy, and register with a real inbox.** Then the same with `production`:

   ```bash
   aws amplifygen3 var set USERS_TABLE <PreviewUsersTable> -e preview
   aws amplifygen3 var set MAIL_FROM "Simón Jobs Lite <no-reply@<domain>>" -e preview
   aws amplifygen3 var set MAIL_TENANT <MailTenantName> -e preview
   aws amplifygen3 var set PRIVACY_NAME "<name>" -e preview
   aws amplifygen3 var set PRIVACY_ADDRESS "<address>" -e preview
   aws amplifygen3 var set PRIVACY_EMAIL "<email>" -e preview
   aws amplifygen3 var set ACCOUNTS on -e preview
   aws amplifygen3 deploy -e preview
   ```

   `/api/health` answers `"accounts": true` when every setting is there. To go back, set `ACCOUNTS` to `off` and deploy.

   Keep `LIMITS_SECRET` as it is: changing it only voids the codes on their way and the day's counters.

Bounce notices reach the inbox of `MAIL_FROM`, if it exists, when SES has [feedback forwarding](https://docs.aws.amazon.com/ses/latest/dg/monitor-sending-activity-using-notifications-email.html) on. They hold the person's address, so treat them as personal data.

When somebody asks to leave the list of addresses that bounced, as the privacy notice offers:

```bash
aws sesv2 delete-suppressed-destination --tenant-name <app>-codes --email-address <email> --region us-east-1
```

The notice also describes this deployment: the 24 hour cookie of Amplify's skew protection and its access log, 5% of the visits for 7 days. If `aws amplifygen3 env get -e production` shows other values, or the days of the log group change, correct the notice.

## Cost

Per month in us-east-1, with prices read on 23 December 2026: SES [$0.16 per 1,000 emails](https://aws.amazon.com/ses/pricing/) on the Essentials plan, where new accounts start, with tenants and Auto Validation included, DynamoDB [$0.625 per million writes and $0.125 per million reads](https://aws.amazon.com/dynamodb/pricing/on-demand/). Estimate with 1.5 codes, 20 writes and 200 reads per person.

| New people in the month | SES | DynamoDB | Total |
|---|---|---|---|
| 100 | $0.02 | under $0.01 | about $0.02 |
| 1,000 | $0.24 | $0.04 | about $0.30 |
| 10,000 | $2.40 | $0.38 | about $2.80 |

Paying each part apart, SES costs $0.10 per 1,000 emails, plus $0.01 for validation and $0.005 for the tenant. The two alarms cost [$0.10 a month each](https://aws.amazon.com/cloudwatch/pricing/), and the first 10 are free.

From 2,000 people a month on, 100 codes a day are not enough and `LIMIT_GLOBAL_MAIL` would have to go up. The AI is not included: `DAILY_BUDGET_USD` limits it with or without accounts.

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
