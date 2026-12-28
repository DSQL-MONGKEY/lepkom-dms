/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import PageContainer from '@/components/layout/page-container';
import { ModuleForm } from '@/features/modules/components/module-form';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { isStaff } from '@/server/auth/access';
import { requirePageUser } from '@/server/auth/session';
import Link from 'next/link';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Modul Baru' };

const nextSteps = [
  {
    title: 'Simpan identitas modul',
    description: 'Kode dan judul menjadi rujukan tetap di seluruh riwayat versi dan merge request.'
  },
  {
    title: 'Impor versi awal atau arsip',
    description:
      'Unggah dokumen .docx, .doc, atau .pdf. Pilih versi induk bila arsip merupakan turunan versi lain.'
  },
  {
    title: 'Mulai revisi pertama',
    description:
      'Workspace revisi tampil sebagai merge request di grafik rilis. Assign bab, reviewer, dan auditor di sana.'
  }
];

export default async function NewModulePage() {
  const user = await requirePageUser();
  if (!isStaff(user)) redirect('/dashboard/modules');

  return (
    <PageContainer
      pageTitle='Modul baru'
      pageDescription='Mulai dari identitas modul. Materi dan riwayat versi ditambahkan pada langkah berikutnya.'
      pageHeaderAction={
        <Button variant='outline' size='sm' render={<Link href='/dashboard/modules' />}>
          <Icons.arrowLeft className='size-4' />
          Kembali ke modul
        </Button>
      }
    >
      <div className='grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start'>
        <ModuleForm />

        <aside className='space-y-4'>
          <section className='bg-card rounded-2xl border p-5'>
            <div className='flex items-center gap-2'>
              <Icons.gitBranch className='text-primary size-4' />
              <h2 className='text-sm font-semibold'>Alur setelah modul dibuat</h2>
            </div>
            <ol className='mt-4 space-y-4'>
              {nextSteps.map((step, index) => (
                <li key={step.title} className='flex gap-3'>
                  <span className='border-border text-muted-foreground mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px]'>
                    {index + 1}
                  </span>
                  <div>
                    <p className='text-sm font-medium leading-snug'>{step.title}</p>
                    <p className='text-muted-foreground mt-1 text-xs leading-relaxed'>
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className='bg-muted/35 rounded-2xl border p-5'>
            <div className='flex items-center gap-2'>
              <Icons.info className='text-muted-foreground size-4' />
              <h2 className='text-sm font-semibold'>Yang perlu diingat</h2>
            </div>
            <ul className='text-muted-foreground mt-3 space-y-2.5 text-xs leading-relaxed'>
              <li className='flex gap-2'>
                <span className='bg-primary mt-1.5 size-1 shrink-0 rounded-full' />
                <span>
                  Kode modul sebaiknya ringkas dan konsisten, misalnya{' '}
                  <span className='text-foreground font-mono'>MK-001</span>.
                </span>
              </li>
              <li className='flex gap-2'>
                <span className='bg-primary mt-1.5 size-1 shrink-0 rounded-full' />
                <span>
                  Mengubah judul atau deskripsi tidak menulis ulang ringkasan perubahan pada versi
                  yang sudah terbit.
                </span>
              </li>
              <li className='flex gap-2'>
                <span className='bg-primary mt-1.5 size-1 shrink-0 rounded-full' />
                <span>
                  Hanya ada satu merge request terbuka per modul; terbitkan atau tutup dulu sebelum
                  memulai revisi baru.
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}
