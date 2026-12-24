import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPreview } from './build-preview.mjs';

const temp = await mkdtemp(join(tmpdir(), 'brick-cannon-test-'));
try {
  const preview = join(temp, 'P1-preview.html');
  await buildPreview(preview);
  const result = spawnSync(process.execPath, ['--test', 'tests/*.test.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, P1_PREVIEW: preview },
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(temp, { recursive: true, force: true });
}
