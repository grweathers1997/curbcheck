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
