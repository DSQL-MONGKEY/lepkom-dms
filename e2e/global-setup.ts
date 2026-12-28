import { execFileSync } from 'node:child_process';

export default async function globalSetup() {
  const baseUrl = process.env.E2E_BASE_URL ?? 'http://localhost:3100';

  try {
    const response = await fetch(`${baseUrl}/api/health`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    throw new Error(
      `Aplikasi tidak dapat diakses di ${baseUrl}. Jalankan "docker compose up -d" terlebih dahulu. (${error instanceof Error ? error.message : String(error)})`,
      { cause: error }
    );
  }

  execFileSync('bun', ['run', 'db:seed:e2e'], { stdio: 'inherit', cwd: process.cwd() });
}
