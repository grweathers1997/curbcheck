# curbchecker growth plan

**Message:** a free community tool that lifts one small daily burden. No ads, no sign-up, nothing asked in return. It is never pitched as a tech venture. Honest, always (see PROTOCOL.md → Outreach rules).

**Goal:** residents who come back every week. Key metric: weekly users with a saved street (`wau-home`). Every channel is tagged `?src=<channel>`, so we can see which places bring residents.

## Engines
| Engine | Owner | Cadence | Runs without George? |
|---|---|---|---|
| Search: street pages, sitemap (live), new cities | Claude | per city | Yes (standing approval) |
| Search: "is sweeping today / this month" pages for holidays and the monthly calendar | Claude | monthly | Yes |
| Built-in sharing: share links (live), "send to roommates" prompt, embeddable widget | Claude | once | Yes |
| Outreach: honest emails to organizations, 15/day max, Tue–Fri | GPT curates lists, Claude reviews | daily | Batches need George through 12/23; after that, existing categories run on standing approval |
| Data quality: "this is wrong" reports become fixes | GPT triages, Claude fixes | weekly | Yes |
| Weekly summary email to George | scheduled task | Mondays | Yes |

## Outreach categories (George approves each new category)
Approved by George, 2026-12-09: `housing`, `council`.
1. `nbhd`: neighborhood associations and councils (Oakland NCPCs, Berkeley neighborhood associations)
2. `housing`: UC Berkeley housing, student co-ops, tenant unions, property managers' public contact lines
3. `library`: branch libraries (resource lists, bulletin boards)
4. `council`: city council member offices (constituent newsletters)
5. `newsletter`: hyperlocal newsletters and community calendars

Every list row needs a published, organization-level address and a source URL in `personal_line` notes. Never private people.

## Measurement loop
Weekly: compare `src-email-<category>-<week>` and `wau-home`. Double down on categories that bring residents back; drop those that don't after about 40 sends.

## Not doing
Posting as residents, sock puppets, fake reviews, buying lists, cold DMs to individuals, flyers on cars or utility poles.
