# Working protocol (curbchecker)

George sets direction and approves. Claude does the work. GPT was removed from the project by George on 2026-12-23.

- Claude branches: `claude/<topic>`. Anything needing George is labeled `needs-george`.
- Every PR description ends with a HANDOFF block in this format:

```
HANDOFF
STATUS: <one line>
DID: <what changed>
NEED FROM GEORGE: <decisions/approvals or "none">
NEXT: <what happens next>
TIME: <timestamp, Pacific>
```

- Keep v1 scope tight (see README). Anything new goes in an issue first, not straight into code.
- This project is separate from CRS and from the income lab.

## Standing merge approval (granted by George 2026-12-09, updated 2026-12-23)

Claude may merge a pull request **without waiting for George** when all of these hold:
1. The Tests workflow passes.
2. Claude has checked any user-facing change in a browser at phone size.
3. It does not touch anything in "Always needs George" below.

George still sees everything: every PR is labeled `needs-george`, and its HANDOFF says what it does. George can revert or veto any change at any time. If Claude is unsure, it waits for George.

### Outreach (standing approval from George, 2026-12-23)
Claude may change outreach template wording and send daily batches to all five categories in GROWTH.md without per-batch review, within the Outreach rules below.

### Always needs George (no standing approval)
- Adding an outreach category beyond the five in GROWTH.md.
- Anything that costs money, creates accounts, adds a secret, or changes repo or DNS settings.
- Anything that collects personal data beyond the anonymous counters.

## Outreach rules (non-negotiable)
- Honest: we are a free community tool. No posing as residents, no fake reviews, no sock-puppet accounts, no posting in communities as if we were someone else.
- Organizations only, at their published contact addresses (neighborhood associations and councils, tenant groups, student housing offices, libraries, council-member newsletters, local newsletters). Never private individuals, and never scraped personal emails.
- One email per organization, and at most one follow-up after 10 or more days. Anyone who says no, or doesn't reply after the follow-up, goes on `outreach/do-not-contact.txt` permanently.
- No more than 15 sends a day.
- Message: free, no ads, no sign-up, nothing asked in return; it lifts one small daily burden. Never framed as a tech venture. Never imply city affiliation or nonprofit status.
