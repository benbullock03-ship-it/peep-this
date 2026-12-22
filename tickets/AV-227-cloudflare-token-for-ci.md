---
id: AV-227
title: Create the Cloudflare token the two datamap CI releases need
status: open
owed: you
depends: []
---

# AV-227: One Cloudflare token, made in the dashboard

Releases from CI for datamap.uk (S-341) and datamap.cymru (W-122) need a `CLOUDFLARE_API_TOKEN` in GitHub. Only the Cloudflare dashboard can make it; the evidence is in AV-215. An agent does everything after this.

1. Open the page below, then Create Token, then Create Custom Token. Name `ci-datamap`, one permission: Account, Cloudflare Pages, Edit. Under Account Resources, include only your own account. Create it and copy the token.
2. With the token still on the clipboard, run the command. It sends the token to both repos without showing it. Never paste the token into chat.

- [ ] Create the `ci-datamap` token and store it in both repos | open: https://dash.cloudflare.com/profile/api-tokens | run: `powershell -NoProfile -Command "Get-Clipboard|gh secret set CLOUDFLARE_API_TOKEN -R benbullock03-ship-it/datamapuk; Get-Clipboard|gh secret set CLOUDFLARE_API_TOKEN -R benbullock03-ship-it/data-map-cymru"` | as: owner | check: `gh secret list -R benbullock03-ship-it/datamapuk && gh secret list -R benbullock03-ship-it/data-map-cymru`

**Done when:** `gh secret list` shows `CLOUDFLARE_API_TOKEN` in both repos.
**Self-check:** the step's `check` command.
**May touch:** those two GitHub secrets.
**Stops at:** any other token, secret or permission.
**Signs off:** the owner.
