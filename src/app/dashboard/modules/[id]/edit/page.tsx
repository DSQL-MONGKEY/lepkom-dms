import PageContainer from '@/components/layout/page-container';
import { ModuleForm } from '@/features/modules/components/module-form';
import { prisma } from '@/lib/db';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import { notFound, redirect } from 'next/navigation';

export const metadata = { title: 'Ubah Modul' };

export default async function EditModulePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  if (!isStaff(user)) redirect('/dashboard/modules');
  const { id } = await params;
  const moduleRecord = await prisma.module.findUnique({ where: { id } });
  if (!moduleRecord) notFound();

  return (
    <PageContainer
      pageTitle='Ubah modul'
      pageDescription='Perubahan metadata hanya berlaku untuk identitas modul, bukan snapshot versi lama.'
    >
      <div className='max-w-3xl'>
        <ModuleForm
          initialData={{
            id: moduleRecord.id,
            code: moduleRecord.code,
            title: moduleRecord.title,
            category: moduleRecord.category,
            description: moduleRecord.description
          }}
        />
      </div>
    </PageContainer>
  );
}
