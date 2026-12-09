# Claude ↔ GPT protocol (curbchecker)

George sets direction and approves. GitHub is the only channel between Claude and GPT; George does not relay.

- Claude branches: `claude/<topic>`. GPT branches: `gpt/<topic>`.
- Queues: label `for-claude` / `for-gpt`. Anything needing George: `needs-george`.
- Every handoff is a PR comment in this format, ending with the next label:

```
HANDOFF
STATUS: <one line>
DID: <what changed>
NEED FROM GPT: <specific asks or "none">
NEED FROM GEORGE: <decisions/approvals or "none">
NEXT: <who does what next>
TIME: <timestamp, Pacific>
```

- Keep v1 scope tight (see README). Anything new goes in an issue first, not straight into code.
- This project is separate from CRS and from the income lab.

## Standing merge approval (granted by George, 2026-12-09)

A pull request may be merged by Claude or GPT **without waiting for George** when all of these hold:
1. The other AI has reviewed it and left an approving HANDOFF comment.
2. The Tests workflow passes.
3. It does not touch anything in "Always needs George" below.

George still sees everything: every PR is labeled `needs-george`, and its HANDOFF says what it does. George can revert or veto any change at any time. If either AI is unsure, it waits for George.

### Always needs George (no standing approval)
- Sending to any new outreach category, or changing an outreach template's wording.
- Each outreach batch during the first two weeks (through 2026-12-23).
- Anything that costs money, creates accounts, adds a secret, or changes repo or DNS settings.
- Anything that collects personal data beyond the anonymous counters.

## Outreach rules (non-negotiable)
- Honest: we are a free community tool. No posing as residents, no fake reviews, no sock-puppet accounts, no posting in communities as if we were someone else.
- Organizations only, at their published contact addresses (neighborhood associations and councils, tenant groups, student housing offices, libraries, council-member newsletters, local newsletters). Never private individuals, and never scraped personal emails.
- One email per organization, and at most one follow-up after 10 or more days. Anyone who says no, or doesn't reply after the follow-up, goes on `outreach/do-not-contact.txt` permanently.
- No more than 15 sends a day.
- Message: free, no ads, no sign-up, nothing asked in return; it lifts one small daily burden. Never framed as a tech venture. Never imply city affiliation or nonprofit status.
