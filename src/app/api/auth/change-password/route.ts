import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { changePasswordSchema } from '@/lib/validation';
import { hashToken } from '@/server/auth/tokens';
import { REFRESH_COOKIE, requireApiUser, revokeAllUserSessions } from '@/server/auth/session';
import { changePassword } from '@/server/auth/service';
import { assertSameOrigin, noStoreJson, parseJson, runApi } from '@/server/http';

export async function POST(request: NextRequest) {
  return runApi(async () => {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const input = await parseJson(request, changePasswordSchema);
    await changePassword(user.id, input.currentPassword, input.newPassword, request);

    const currentToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (currentToken) {
      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(currentToken) }
      });
      if (session) await revokeAllUserSessions(user.id, session.id);
    }

    return noStoreJson({ ok: true });
  });
}
