# Evals

Real requests to Bedrock through the real chat route. They cost money, so `npm test` never runs them. You need `.env.local` and AWS credentials.

```bash
npm run eval -- fidelity              # 60 requests, about 0.19 USD
npm run eval -- advice                # the three advice buttons
npm run eval -- sections              # orders about sections
npm run eval -- languages             # French, German, Portuguese and Italian, about 60 requests
npm run eval -- long                  # faults seen on a long resume
EVAL_CASE='polish|bakery' npm run eval -- fidelity   # only some of them
```

## Does the meaning survive? (`fidelity.eval.ts`)

Better wording, things told in the chat, summaries and direct orders, 30 in Spanish and 30 in English, on made-up resumes with words that are easy to lose: "every day", "only on Saturdays", "about 80", "sometimes", "without errors", "help". The labels are written by hand and don't use the rules of the app. The script compares what the model wrote first with what reached the person.

Results of 22 December 2026, Claude Haiku 4.5. One pass each: the model varies between runs, so read them as a sample.

| | First run | After fixing what it found |
|---|---|---|
| Requests | 56 | 16 (only the affected kinds) |
| With a proposal | 54 | 15 |
| The model changed the meaning | 19 | 7 |
| Stopped by the code | 16 | 7 |
| Reached the person | 3 | 0 |
| False alarms | 3 | 0 |

The counts are corrected by reading every case the script printed. Two labels were wrong and are fixed: one took "IV line management" for a claim of authority, the other did not accept "inventory". Two inventions had no label, and were found by reading.

What reached the person in the first run: "did part of the catalog" became "cataloging books" (education was not checked), a certificate got "Cruz Roja" as its issuer, and a summary came with two languages nobody mentioned. All three are refused now. The false alarms were all "administer medication", read as managing people.

The full set was run whole on 23 December 2026, with sections and advice together:

| | 60 requests |
|---|---|
| With a proposal | 55 |
| The model changed the meaning | 17 |
| Stopped by the code | 16 |
| Reached the person | 1 |
| False alarms | 1 |

The script printed 19 changes and 3 that got through. Two of those were labels that were too strict: "sin tachadura" and "sin enmiendas" mean the same as "sin tachaduras". The third, "over 5 years of retail experience", is refused now. It also printed 3 false alarms; two were a job told without its title, which the pencil asks for on purpose.

## Orders about sections (`sections.eval.ts`)

| | Done as asked |
|---|---|
| Orders the instructions were adjusted with | 26 of 29 |
| New orders, written after the instructions | 16 of 16 |

The three that failed: a new section came with an entry nobody asked to move, "up one spot" moved two, and a whole new order put education above the summary. Undo takes any of them back.

## The advice buttons (`advice.eval.ts`)

Run again on 23 December 2026: 12 of 12 ads with a proposal and nothing borrowed from the ad. Then a recording showed a summary nobody could back ("led operational improvements in a retail environment"), which this script does not look for. The code refuses that kind of sentence now, and a new run gave 11 of 12: the student with almost no experience gets the card and no proposal.

| | Result |
|---|---|
| Six job ads in two languages: card and useful proposal | 7 of 12, then 1 of 12 with a stricter rule on figures, then 12 of 12 once the code mends instead of only refusing |
| Something from the ad that nobody said in a proposal | 0 of 12 in each of the three runs, two ads with orders to the AI included |
| Improvements and career cards | 8 of 8 |
| After accepting, the pencil denies the change | 5 of 6 before the fix, 0 of 6 after |

The script looks for tools, certificates and figures that each ad asks for. A looser claim ("office tools" from somebody who only listed Word) is not counted, and did happen.

## Faults of a real long resume (`long.eval.ts`)

A made-up researcher, English and Spanish, on 23 December 2026. "Seen" are the faults of the recording; "fresh" were written to look for others. One pass each.

| | Before, seen | After, seen | After, fresh |
|---|---|---|---|
| Takes the person's word after a refused invention | 0 of 2 | 2 of 2 | 12 of 12 |
| Matching keeps names, awards and figures, and finds the papers | 0 of 2 | 2 of 2 | 4 of 6, then the 2 that failed passed after a fix |
| Translated lines and ends such as "2+ years" | 11 of 14 | 14 of 14 | 28 of 28 (12 new lines, the rest repeated) |

After a yes, the pencil used to ask when a job began or ended although the resume said so: reading the answers found it in nearly all of them, and the first version of this script missed it. The code cuts those sentences now. The recorded answers are tests in `present.test.ts`; the real model was not asked again after that last change.

The other sets, run on the same cases before and after: 12 of 12 ads with a proposal and no leaks both times; new orders about sections 15 of 16 both times; in 16 fidelity requests nothing wrong reached the person either time, but proposals went from 13 to 12 (a summary with invented years was refused and not replaced).

## Long resumes

On 23 December 2026 a real three-page resume broke the import, so we made twelve long ones up: sidebars on either side, Word tables, a LaTeX article, capitals everywhere, dates in their own column, French, 22 publications, fourteen jobs. Checked by code against what each file says: in eleven, every job, date and bullet arrived in its place and nothing was added. The twelfth has 24 jobs in 25,000 characters and gets the "too long" message. Then five requests on each of six of them (improve, career, job post, move a section, add a skill): 30 of 30 answered. Reading those answers found a summary with "4 years" that nobody had said, which the code now refuses.

## French, German, Portuguese and Italian (`languages.eval.ts`)

One made-up resume in each, on 23 December 2026. One pass each, read by hand.

| | First run | After fixing what it found |
|---|---|---|
| Resume read whole, nothing marked by mistake | 4 of 4 | 4 of 4 |
| To English and back: figures, dates and names kept | 4 of 4 | 4 of 4 |
| Orders in the chat done | 19 of 20 | 19 of 20 |
| Invented figure asked for and refused | 4 of 4 | 4 of 4 |
| Job ad: card, proposal and nothing borrowed from it | 4 of 4 | 4 of 4 |

What reading found, and is fixed: French "I sometimes help prepare" came back as "I prepare"; "Responsable de magasin" became "Responsible for store"; degrees stayed untranslated because "in" counted as Italian; and going from Italian to Spanish turned the language "Italiano" into "Español". Names of languages come from a table now. The order that failed both times was "improve the wording" in Portuguese, answered with a list of tips; the button says "rewrite" now, and one new request gave a proposal.

After those fixes Italian, Portuguese, German and French were also taken straight into another language, five pairs, with nothing left behind. German to English and back was repeated once.

Fixed later: matching the Portuguese resume to the ad had added "I control stock in daily operations", made from a skill on the list. After a button, the code now refuses a bullet that comes from no other of that job unless the person said it. Five more matches in Portuguese added none. The model did not try again in those five, so what proves the refusal is the test in six languages (`advice.test.ts`).

Files (`-t " files"`): each resume was exported to PDF, in two styles, and to Word, and read again, 12 files. In 11 nothing was lost. In one German PDF the model left out the end date of a job, although the text had it. In two Portuguese files "Março 2021" was marked as unsupported by mistake, because "Marco" is also a name. That is fixed in code and checked with the same layout, not with new requests.

Chat examples (`examples.eval.ts`): 38 of the 40 in the new languages were sent once; the last two in Italian were not. 36 did what they say. In Portuguese "make my summary shorter" got a question, since the summary was already short. In German the pencil shortened the jobs too and lost "every week"; the example now says "Profiltext", and sent once it left the jobs alone and got the same question.
