import 'dotenv/config';
import { prisma } from '../src/lib/db';
import { getEnv } from '../src/lib/env';
import { hashPassword } from '../src/server/auth/password';
import { generateOpaqueToken, hashToken } from '../src/server/auth/tokens';

async function main() {
  const env = getEnv();
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@lepkom.local').trim().toLowerCase();
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Administrator LepKom';
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.status === 'ACTIVE' && existing.passwordHash) {
    if (existing.role !== 'ADMIN') {
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
      console.warn(`User ${email} sudah aktif; role dinaikkan menjadi ADMIN.`);
    } else {
      console.warn(`Admin ${email} sudah aktif. Tidak ada perubahan.`);
    }
    return;
  }

  if (existing && existing.status !== 'INVITED') {
    await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN', status: 'ACTIVE' } });
    console.warn(`User ${email} diaktifkan kembali sebagai ADMIN.`);
    return;
  }

  if (password) {
    if (password.length < 8) throw new Error('BOOTSTRAP_ADMIN_PASSWORD minimal 8 karakter');
    const passwordHash = await hashPassword(password);
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { name, role: 'ADMIN', status: 'ACTIVE', passwordHash }
      });
    } else {
      await prisma.user.create({
        data: { email, name, role: 'ADMIN', status: 'ACTIVE', passwordHash }
      });
    }
    console.warn(`Admin ${email} dibuat dengan password dari environment.`);
    return;
  }

  const token = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + env.INVITE_TTL_HOURS * 60 * 60 * 1000);
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: { name, role: 'ADMIN' } })
    : await prisma.user.create({ data: { email, name, role: 'ADMIN', status: 'INVITED' } });

  await prisma.$transaction(async (tx) => {
    await tx.inviteToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.inviteToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt, createdById: user.id }
    });
  });

  const inviteUrl = `${env.APP_URL.replace(/\/$/, '')}/invite/${token}`;
  console.warn(`Admin ${email} siap diaktivasi. Buka tautan berikut (berlaku ${env.INVITE_TTL_HOURS} jam):`);
  console.warn(inviteUrl);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
