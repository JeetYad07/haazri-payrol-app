# Putting the demo online

Sample data only. Never paste the values below into a chat, an email or the code.

1. **Neon:** create a project in Singapore. Copy the direct connection string (connection pooling off).
2. **Your own Terminal**, in the project folder. This works only on an empty database and prints every password once. Save them in a password manager.

       read -rs OWNER_URL && export OWNER_URL     # paste the Neon string, press Enter
       node scripts/seed.ts
       unset OWNER_URL

3. **Render:** New > Blueprint, choose the GitHub repository. Enter the printed `DATABASE_URL` and `PANEL_URL` when asked.
4. **Render:** service > Settings > Deploy Hook, copy it.
5. **GitHub:** repository > Settings > Secrets and variables > Actions. Add secrets `OWNER_URL` (Neon string) and `RENDER_DEPLOY_HOOK`. Add variable `DEPLOY_ENABLED` = `true`.

From then on, each push to `main` is tested, then the database is updated, then the app is deployed. If a test fails, nothing goes online.

The setup command refuses any online database that already has tables, so the online demo cannot be reset by accident.
The free app sleeps when idle and takes about a minute to wake. Open it before a client meeting.

**Before real worker data:** 2FA, tested backups, paid hosting, and a CA's approval of the pay rules.
