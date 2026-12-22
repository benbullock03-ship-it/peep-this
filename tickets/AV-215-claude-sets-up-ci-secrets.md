---
id: AV-215
title: Claude sets up CI secrets and the server deploy key itself
status: blocked
reason: waiting on AV-227, the Cloudflare token only the dashboard can make
wake: ticket:AV-227
depends: [AV-227]
---

# AV-215: CI secrets without the owner

**Why:** owner decision 17, 21 Dec 2026: Claude sets up CI secrets itself. `gh` is logged in with repo and workflow scopes, and `wrangler` is OAuth-logged in. Global rule: try it first, and leave the owner only what truly needs them (a secret entered by hand, a paid plan, UAC). CI releases (pollmapuk 105, S-341, W-122) need Cloudflare and deploy credentials in GitHub secrets.

**What to build:**
1. Check what exists: `gh auth status` and scopes, `gh secret list` per repo, `npx wrangler whoami`, the account id.
2. **Cloudflare API token:** find out whether one can be created without the dashboard (for example `wrangler` OAuth scopes, or the Cloudflare API `POST /user/tokens` with the OAuth token, scoped to Pages edit, R2 and Workers as needed). If it can, create a least-privilege token, store it with `gh secret set CLOUDFLARE_API_TOKEN` (and `CLOUDFLARE_ACCOUNT_ID`) per repo without printing it. If it cannot, record the evidence and file the one remaining step as a ticket with `owed: you` holding the exact dashboard action; that is the only owner step.
3. **CI deploy key for the server:** generate a keypair on the Hetzner box (or locally, then move the private half there), add the public half as a repo deploy key with write access where Hawk must push (HK-71), store the private half only on the server, and record key names and repos in Progress (never the key).

**Done when:**
- `gh secret list` shows the required secrets in each CI release repo, or the single owed step exists with its exact action.
- A throwaway workflow run (`workflow_dispatch`) proves the token authenticates (`wrangler whoami` or `pages project list`), then is deleted.
- The server can push to each repo that needs it with the deploy key; nothing secret is in git, logs or this ticket.

**May touch:** GitHub repo secrets and deploy keys through `gh`, a temporary workflow file (removed after), the server's `~/.ssh` as the `hawk` user, this ticket. Not any `.env` contents in output.

**Self-check:** `gh secret list -R <repo>` and `gh repo deploy-key list -R <repo>`, names only.
**Stops at:** any secret value; the `wrangler` account; the server's SSH beyond the `hawk` user.
**Signs off:** the owner.

**Depends:** none. Links: pollmapuk 105, datamapuk S-341, datamap.cymru W-122, Hawk HK-71.

## Progress

22 Dec, read-only look (names only; nothing was created or set):

| Repo | Cloudflare secrets | Deploy key for Hawk |
|---|---|---|
| `datamapuk/siambr` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` set | none |
| `datamapuk/pollmapuk` | none, none needed (releases from the Hawk server, ruling on 105) | `hawk-server`, read-write |
| `benbullock03-ship-it/datamapuk` | none, S-341 needs both | none; one read-only key for the API server |
| `benbullock03-ship-it/data-map-cymru` | none, W-122 needs both | none |

- `gh` has the `repo` and `workflow` scopes, so an agent can set secrets and deploy keys.
- **A Cloudflare token cannot be created without the dashboard.** Wrangler's login scopes (`DefaultScopes` in `wrangler-dist/cli.js`) hold no API token permission. Cloudflare's docs say the first token that can create others must itself be made in the dashboard (https://developers.cloudflare.com/fundamentals/api/how-to/create-via-api/). Siambr's stored token cannot be read back out of GitHub.
- The one owner step is AV-227.

## Agent steps

- [ ] After AV-227: set `CLOUDFLARE_ACCOUNT_ID` in the two datamap repos (an id, not a secret; `npx wrangler whoami` prints it).
- [ ] After AV-227: a throwaway `workflow_dispatch` workflow in each of the two repos runs `npx wrangler pages project list`, then is deleted.
- [ ] On the server as `hawk`: one keypair each for `datamapuk` and `data-map-cymru`, the public half added with `gh repo deploy-key add <file> -R <repo> -t hawk-server --allow-write`, then `git push --dry-run` from the server. Needed once S-341 and W-122 have Hawk push `release-*` tags (HK-71). This run was told to set no secrets.

## Decisions taken without a ruling

- Self-check, Stops at and Signs off were missing and are filled in above from the ticket's own text.
- `npx wrangler whoami` was not run, because every `wrangler` call on this account needs the owner's ask.
- One token for both datamap repos, limited to Pages edit. S-341 deploys a Pages bundle; neither ticket names R2 or Workers for the release.

## Checks

1. pass: the single owed step exists with its exact action; evidence: AV-227
2. open: a throwaway workflow proves the token; evidence: waits on AV-227
3. open: the server can push to each repo that needs it; evidence: pollmapuk's key exists (`gh repo deploy-key list`), the other two are the third agent step

## Owed before done

- AV-227 (owner), then the three agent steps.
