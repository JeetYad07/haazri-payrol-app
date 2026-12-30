// Runs a private Postgres for this project in .data/pg, on 127.0.0.1:5433 only.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = resolve(root, '.data/pg');
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const running = () => spawnSync('pg_ctl', ['status', '-D', dir]).status === 0;

if (process.argv[2] === 'stop') {
  if (running()) run('pg_ctl', ['stop', '-D', dir, '-m', 'fast']);
} else {
  const fresh = !existsSync(resolve(dir, 'PG_VERSION'));
  if (fresh) {
    mkdirSync(resolve(root, '.data'), { recursive: true });
    run('initdb', ['-D', dir, '-U', 'owner', '--auth=trust', '-E', 'UTF8', '--locale=C']);
  }
  if (!running()) {
    run('pg_ctl', ['start', '-w', '-D', dir, '-l', resolve(root, '.data/pg.log'),
      '-o', "-p 5433 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''"]);
  }
  if (fresh) {
    run('createdb', ['-h', '127.0.0.1', '-p', '5433', '-U', 'owner', 'payroll']);
    run(process.execPath, [resolve(root, 'scripts/seed.ts')]);
  } else {
    run(process.execPath, [resolve(root, 'scripts/migrate.ts')]);
  }
}
