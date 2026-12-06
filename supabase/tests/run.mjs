// pnpm test:db — все миграции по порядку на встроенном Postgres с ролями Supabase, потом сценарии прав.
// Прод не трогает. Стенд: supabase/tests/harness.mjs (beesting pg-harness).
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const migrations = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
  .map((f) => `supabase/migrations/${f}`).join(',');
const scenarios = ['supabase/tests/m1-rights.mjs', 'supabase/tests/demo-seed.mjs', 'supabase/tests/draw.mjs', 'supabase/tests/chat.mjs', 'supabase/tests/reveal-delete.mjs', 'supabase/tests/notifications.mjs', 'supabase/tests/thanks.mjs', 'supabase/tests/telegram.mjs', 'supabase/tests/pool.mjs', 'supabase/tests/corporate.mjs', 'supabase/tests/differential.mjs', 'supabase/tests/sandbox.mjs', 'supabase/tests/secret-mode.mjs', 'supabase/tests/delivery.mjs'];

for (const [i, scenario] of scenarios.entries()) {
  const args = ['supabase/tests/harness.mjs', '--repo', '.', '--migrations', migrations, '--scenario', scenario];
  if (i > 0) args.push('--no-audit');
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
