# Putting the demo online

Sample data only. Never paste the values below into a chat, an email or the code.

1. **Neon:** `neon link`, then `neon env pull`. This saves the owner login in `.env.local`, which the app does not use.
2. **First setup**, once, on an empty database. It saves the generated passwords and links in `.env.online` instead of showing them.

       node --env-file=.env.local -e 'process.env.OWNER_URL=process.env.DATABASE_URL_UNPOOLED; import("./scripts/seed.ts")'

3. **Render:** New > Blueprint, choose the GitHub repository. When asked, enter `APP_DATABASE_URL` and `PANEL_DATABASE_URL` from `.env.online`, without the quotes.
4. **Render:** service > Settings > Deploy Hook, copy it.
5. **GitHub:** repository > Settings > Secrets and variables > Actions. Add secrets `OWNER_URL` (the value of `DATABASE_URL_UNPOOLED` in `.env.local`) and `RENDER_DEPLOY_HOOK`. Add variable `DEPLOY_ENABLED` = `true`.

From then on, each push to `main` is tested, then the database is updated, then the app is deployed. If a test fails, nothing goes online.

The setup command refuses any online database that already has tables, so the online demo cannot be reset by accident.
The free app sleeps when idle and takes about a minute to wake. Open it before a client meeting.

**Before real worker data:** 2FA, tested backups, paid hosting, and a CA's approval of the pay rules.

If this computer cannot find `neon.tech` addresses, the router's DNS is blocking them. Setting the Mac's DNS to 8.8.8.8 fixes it. Render and GitHub are not affected.
