# Haazri (working name)

Attendance and payroll demo for small companies. All companies, people and payments in it are fictional.

    npm install
    npm run demo

Open http://localhost:3100. Needs Node 24+ and PostgreSQL 14+ on the PATH. The first run creates a private database in `.data/`.

| Company | Admin (`/admin/login`) | Auditor (`/login`) |
|---|---|---|
| Suryodaya Castings | admin@suryodaya.example | auditor@suryodaya.example |
| Neelam Garments | admin@neelam.example | auditor@neelam.example |

Passwords: `demo-admin` and `demo-audit`.

**Owner panel** (you, not clients): `/owner/login`, `owner@haazri.example`, password `demo-owner`. It adds and pauses companies, resets passwords and sets the PF and ESI rates for all companies. Its database role cannot read workers, attendance or pay.

- `npm run db:reset` erases everything, including companies you added, and restores the demo data. Run it before each client demo.
- `npm test` runs the pay, database and online-setup tests on temporary databases. Your demo data is not touched.
- `npm run build && npm run test:browser` runs the browser tests on throwaway databases (needs Chrome).
- `npm run db:stop` stops the database.

To put it online, follow `docs/deploy.md`.

This is a demo. Section 9 of the spec in `docs/` lists what is required before real data goes in.
