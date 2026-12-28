# Frequency maps · formative study v1

Status: protocol only. No participants, recruitment, recordings or analytics. Obtain approval and consent before any sessions or collection. Use fresh local guests and fictional inputs. Do not collect names, contacts, résumés, code or verbatim quotations. The CSV is empty by design. If approved, keep coded observations locally under an agreed retention period. Use a random study code for follow-ups, no identity key. Stop on request.

## Moderator card

Plan 6–8 sessions balanced across these fictional starting points. Ask about prior exposure only in broad bands.

- Beginner: Sam has written loops and lists in a first course, but has never chosen a dictionary independently. A student group needs a repeatable check on changing files.
- New graduate: Jo has used dictionaries and written tests, wants a backend interview rehearsal and has a weekend to prototype a release checker.

Read: “We are testing the studio. You can pause or stop at any time. Show me where you would begin. I will stay quiet during independent work. If you want help, tell me and we can switch to practice.”

1. Baseline (8 min). Give one task below on paper or in a local editor without resources. Ask for code or precise pseudocode, then ask “What stays true after each item, why this strategy and what does it cost?” No feedback until after transfer.
2. Navigation (3 min). Start on Today. Ask them to prepare for a backend coding interview as a guest. Time to first intentional action that advances that goal (target choice, beginning diagnostic or opening model). Think aloud only during navigation. Record detours and requests separately.
3. Journey (up to 35 min). Observe placement, scaffold use, first incorrect attempt, debugging, independent work and self-reports. Offer a pause for setup. Never count an app report alone as observed success. Note if a learner bypasses foundations but cannot trace the first case, or knows the method and gets blocked by wording. At the cap record the last step, not a failure by default.
4. Immediate transfer (8 min). Give the next unseen form under baseline conditions. Then ask for strategy, invariant, complexity and a counterexample. Record assistance before giving feedback.
5. Build (10 min). Ask for a project brief for the fictional group, then change the constraint to offline only. Ask them to export evidence. Inspect in place. Score one each for feasible scope, aligned milestone, falsifiable input/output test and accurate evidence status. A checkbox alone earns no credit. Ask where they felt stuck and what they would do next.
6. At 24 and 168 hours from study, give a fresh form for 8 min **before** opening any reviews. Same instructions. Note intervening practice, actual elapsed hours and missed visits. Day-one retrieval can affect day seven.

## Parallel forms (moderator only)

Rotate ABCD, BCDA, CDAB and DABC across baseline, immediate, day one and day seven within each group. Show only the current prompt. All use case-sensitive strings, preserve input and aim for expected linear time. Each asks for a different domain rule using the same two-pass workload. These probe near transfer, not general interviewing ability.

| Form | Prompt | Example |
|---|---|---|
| A | Return sensor IDs appearing exactly twice, once each in order of first reading. | p q p r q → p q |
| B | Return ticket IDs with at least two scans, once each in order of first scan. | t u u t u → t u |
| C | Return lane IDs with exactly three visits, once each in order of first visit. | a b b a b a → a b |
| D | Return job IDs with at least three failures, once each in order of first failure. | j k k k j j k → j k |

Apply the same five checks privately by dry run or observed local run. For threshold t use empty input, t−1 copies of x, t copies, t+1 copies, then z followed by t copies of A and t−1 more of z. Expect empty, empty, x, x only for “at least”, then z A. Check no input mutation. Never substitute self-reports for observation. Repeated forms share a pattern and difficulty is hypothesized, not calibrated.

## Scoring and decision rules

One CSV row per stage per study code. Record seconds to meaningful action only on navigation. Mark assistance (none, built-in, external, moderator), result (observed run, dry run, reported, incomplete), checks passed out of five, mutation and independent success (all checks, unchanged input, no help). Score explanation 0–3 for strategy justification, correct invariant and time/space reasoning. Record errors by type (ordering, boundary, double count, complexity, setup, navigation), stop point and reason (voluntary, time cap, technical, missing). Use NA for missing data. Separate reports from observed and dry-run results.

Before sessions: hypothesize at least 3 in 4 reach practice within 90 seconds unaided, at least half solve immediate transfer unaided with explanation ≥2, and at least half produce a brief scoring ≥3. Compare matched baseline and recall by profile and form, report raw denominators, attrition and uncertainty. Review every misplacement. No causal, employment or generalized efficacy claims.

## Next family · design only, blocked

Before shipping two pointers and sliding windows, review observed placement errors, transfer, retention and accessibility with both groups. Revise repeated blockers and rerun affected tasks. Proposed progression: distinguish sorted pair search from contiguous intervals, trace pointer movement, repair an off-by-one, justify why shrinking works only under the stated constraint, then transfer to a bounded sensor window. Include empty input, duplicates and a negative-value counterexample. No runtime content or route is enabled.
