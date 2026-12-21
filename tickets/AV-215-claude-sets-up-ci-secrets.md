---
id: AV-215
title: Claude sets up CI secrets and the server deploy key itself
status: open
depends: []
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

**Depends:** none. Links: pollmapuk 105, datamapuk S-341, datamap.cymru W-122, Hawk HK-71.
