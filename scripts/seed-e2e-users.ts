import 'dotenv/config';
import { prisma } from '../src/lib/db';
import { hashPassword } from '../src/server/auth/password';
import { E2E_PASSWORD, E2E_USERS } from '../e2e/users';
import { cleanupE2eDemoData } from '../e2e/cleanup-data';

async function main() {
  const removed = await cleanupE2eDemoData();
  if (removed > 0) {
    console.warn(`Data demo E2E lama dibersihkan: ${removed} modul (modul non-E2E tidak disentuh).`);
  }

  const passwordHash = await hashPassword(E2E_PASSWORD);

  for (const account of E2E_USERS) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        role: account.role,
        status: 'ACTIVE',
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null
      },
      create: {
        email: account.email,
        name: account.name,
        role: account.role,
        status: 'ACTIVE',
        passwordHash
      }
    });
  }

  console.warn('\nAkun E2E siap dipakai (tersimpan langsung di database):');
  for (const account of E2E_USERS) {
    console.warn(`- ${account.key.padEnd(9)} | ${account.email.padEnd(30)} | ${account.role.padEnd(9)} | ${E2E_PASSWORD}`);
  }
  console.warn('Semua akun menggunakan password yang sama di atas.\n');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
