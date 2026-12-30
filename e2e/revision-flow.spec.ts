import { expect, test, type Browser, type Page } from '@playwright/test';
import path from 'node:path';
import { E2E_PASSWORD, E2E_USERS, e2eUser, type E2eUser } from './users';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3100';
const FIXTURE = path.resolve(process.cwd(), 'e2e/fixtures/modul-contoh.docx');

async function login(page: Page, user: E2eUser) {
  await page.goto('/login');
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('input[type=email]').fill(user.email);
  await page.locator('input[type=password]').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.waitForLoadState('networkidle');
}

async function openAs(browser: Browser, user: E2eUser) {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const page = await context.newPage();
  await login(page, user);
  return { context, page };
}

async function chooseOption(page: Page, triggerSelector: string, optionName: string | RegExp) {
  await page.locator(triggerSelector).click();
  await page.getByRole('option', { name: optionName }).click();
}

async function addMember(page: Page, name: RegExp, roleLabel: string) {
  await page.getByRole('button', { name: 'Tambah anggota' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await chooseOption(page, '#userId', name);
  await chooseOption(page, '#role', roleLabel);
  await dialog.getByRole('button', { name: 'Simpan anggota' }).click();
  await expect(dialog).toBeHidden();
}

test('alur lengkap revisi modul: impor, workspace, submission, approval, publish, share publik', async ({
  page,
  browser
}) => {
  test.setTimeout(180_000);

  const runId = Date.now().toString(36).toUpperCase();
  const code = `E2E-${runId}`;
  const title = `Modul Demo E2E ${runId}`;
  const workspaceTitle = `Revisi E2E ${runId}`;
  const itemTitle = 'Bab 1 - Pendahuluan E2E';
  const admin = e2eUser('admin');
  const leadUser = e2eUser('lead');
  const reviewerUser = e2eUser('reviewer');
  const assistantUser = e2eUser('assistant');

  // 1. Admin membuat modul dan mengimpor versi arsip 2014.
  await test.step('Admin membuat modul dan mengimpor versi historis', async () => {
    await login(page, admin);
    await page.goto('/dashboard/modules/new');
    await page.locator('#code').fill(code);
    await page.locator('#title').fill(title);
    await page.locator('#category').fill('Pengujian E2E');
    await page
      .locator('#description')
      .fill('Data demo hasil E2E yang sengaja dibiarkan untuk dilihat.');
    await page.getByRole('button', { name: 'Buat modul', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/modules\/[a-z0-9]+$/);

    await page.getByRole('button', { name: 'Impor versi historis' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#year').fill('2014');
    await dialog.locator('#changeSummary').fill('Arsip awal modul edisi 2014 (seed E2E).');
    await dialog.locator('#import-version-file').setInputFiles(FIXTURE);
    await dialog.getByRole('button', { name: 'Impor versi', exact: true }).click();
    await expect(dialog).toBeHidden();
    const firstCommit = page.locator('[data-graph-node^="version:"]').first();
    await expect(firstCommit).toContainText('v1');
    await expect(firstCommit).toContainText('AKTIF');

    // Tunggu worker mengonversi DOCX menjadi PDF dan halaman memuat ulang status preview.
    await expect
      .poll(
        async () => {
          await page.reload();
          await page.waitForLoadState('networkidle');
          return page.getByRole('button', { name: 'Lihat PDF' }).count();
        },
        { timeout: 60_000, intervals: [1500, 2000, 3000] }
      )
      .toBeGreaterThan(0);

    // Viewer PDF dibuka lewat navigasi browser (iframe/tab) yang hanya membawa cookie sesi,
    // bukan header Bearer. Endpoint internal harus mengembalikan redirect ke storage, bukan 401.
    const previewHref = await page
      .locator('a[href^="/api/files/"][href$="/preview"]')
      .first()
      .getAttribute('href');
    expect(previewHref).toBeTruthy();
    const previewResponse = await page.request.get(previewHref!, { maxRedirects: 0 });
    expect(previewResponse.status()).toBe(302);
    const previewPdf = await page.request.get(previewHref!);
    expect(previewPdf.status()).toBe(200);
    expect(previewPdf.headers()['content-type'] ?? '').toContain('pdf');
  });

  const moduleUrl = page.url();

  // 2. Lead membuat workspace, menambah anggota, dan membuat item pekerjaan.
  const { context: leadContext, page: leadPage } = await openAs(browser, leadUser);
  let workspaceUrl = '';
  let itemUrl = '';

  await test.step('Lead membuat workspace, menambah asisten + reviewer, dan item Bab 1', async () => {
    await leadPage.goto(moduleUrl);
    await leadPage.getByRole('button', { name: 'Mulai revisi' }).click();
    const dialog = leadPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#title').fill(workspaceTitle);
    await dialog
      .locator('#scope')
      .fill('Memperbarui Bab 1 dan menambahkan studi kasus untuk edisi 2026.');
    await dialog.getByRole('button', { name: 'Buat workspace' }).click();
    await leadPage.waitForURL(/\/dashboard\/workspaces\/[a-z0-9]+$/);
    workspaceUrl = leadPage.url();

    // Node merge request terbuka harus muncul di grafik rilis modul.
    await leadPage.goto(moduleUrl);
    const openMrNode = leadPage.locator('[data-graph-node^="workspace:"]').first();
    await expect(openMrNode).toBeVisible();
    await expect(openMrNode).toContainText('!1');
    await expect(openMrNode).toContainText('MR terbuka');
    await leadPage.goto(workspaceUrl);
    await expect(leadPage.getByText('Merge request', { exact: true }).first()).toBeVisible();

    await addMember(leadPage, /Asisten E2E/, 'Kontributor');
    await expect(leadPage.getByText(assistantUser.name).first()).toBeVisible();
    await addMember(leadPage, /Reviewer E2E/, 'Reviewer');
    await expect(leadPage.getByText(reviewerUser.name).first()).toBeVisible();

    await leadPage.getByRole('button', { name: 'Tambah item', exact: true }).click();
    const itemDialog = leadPage.getByRole('dialog');
    await expect(itemDialog).toBeVisible();
    await itemDialog.locator('#title').fill(itemTitle);
    await itemDialog
      .locator('#description')
      .fill('Perbarui materi pembuka dan tambahkan contoh studi kasus.');
    await chooseOption(leadPage, '#assigneeId', /Asisten E2E/);
    await itemDialog.getByRole('button', { name: 'Tambah item', exact: true }).click();
    await expect(itemDialog).toBeHidden();
    await expect(leadPage.getByText(itemTitle).first()).toBeVisible();

    await leadPage.getByRole('button', { name: 'Buka item' }).first().click();
    await leadPage.waitForURL(/\/items\/[a-z0-9]+$/);
    itemUrl = leadPage.url();
  });

  // 3. Asisten mengunggah submission.
  const { context: assistantContext, page: assistantPage } = await openAs(browser, assistantUser);

  await test.step('Asisten mengunggah submission untuk item yang ditugaskan', async () => {
    await assistantPage.goto(itemUrl);
    await assistantPage.getByRole('button', { name: 'Unggah submission' }).click();
    const dialog = assistantPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#submission-file').setInputFiles(FIXTURE);
    await dialog.locator('#note').fill('Revisi Bab 1 oleh asisten: menambah studi kasus.');
    await dialog.getByRole('button', { name: 'Unggah dan ajukan review' }).click();
    await expect(dialog).toBeHidden();
    await expect(assistantPage.getByText('Submission v1', { exact: true }).first()).toBeVisible();
    await expect(assistantPage.getByText('Menunggu review').first()).toBeVisible();
  });

  // 4. Reviewer staff menyetujui submission.
  const { context: reviewerContext, page: reviewerPage } = await openAs(browser, reviewerUser);

  await test.step('Reviewer staff menyetujui submission', async () => {
    await reviewerPage.goto(itemUrl);
    await reviewerPage.getByRole('button', { name: 'Review', exact: true }).click();
    const dialog = reviewerPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('textarea').fill('Sudah sesuai scope. Lanjutkan ke finalisasi.');
    await dialog.getByRole('button', { name: 'Setujui', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(reviewerPage.getByText('Disetujui').first()).toBeVisible();
    await expect(
      reviewerPage.getByText('Sudah sesuai scope. Lanjutkan ke finalisasi.').first()
    ).toBeVisible();
  });

  // 5. Lead mengunggah file final, publish, lalu membuat share publik.
  let versionUrl = '';
  let shareUrl = '';

  await test.step('Lead mengunggah kandidat rilis, menerbitkan versi, dan membuat share publik', async () => {
    await leadPage.goto(workspaceUrl);
    await expect(leadPage.getByText('Commit di MR ini (1)')).toBeVisible();
    await expect(
      leadPage.getByText('Revisi Bab 1 oleh asisten: menambah studi kasus.').first()
    ).toBeVisible();
    await leadPage.getByRole('button', { name: 'Unggah file final' }).click();
    const dialog = leadPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#candidate-file').setInputFiles(FIXTURE);
    await dialog.locator('#note').fill('Pembaruan Bab 1 dan studi kasus edisi 2026 (E2E).');
    await dialog.getByRole('button', { name: 'Unggah kandidat' }).click();
    await expect(dialog).toBeHidden();
    await expect(leadPage.getByText('Kandidat siap', { exact: true })).toBeVisible();

    await leadPage.getByRole('button', { name: 'Merge & terbitkan v2', exact: true }).click();
    const confirm = leadPage.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Merge & terbitkan v2', exact: true }).click();
    await leadPage.waitForURL(/\/dashboard\/versions\/[a-z0-9]+$/);
    versionUrl = leadPage.url();
    await expect(leadPage.getByText(/Versi 2 \(2026\)/).first()).toBeVisible();

    await leadPage.goto(moduleUrl);
    const mergedNode = leadPage.locator('[data-graph-node^="version:"]').first();
    await expect(mergedNode).toContainText('v2');
    await expect(mergedNode).toContainText('AKTIF');
    await expect(mergedNode).toContainText('!1 digabung');
    await expect(leadPage.locator('[data-graph-node^="workspace:"]')).toHaveCount(0);
    await leadPage.getByRole('button', { name: 'Bagikan link publik' }).click();
    const shareDialog = leadPage.getByRole('dialog');
    await expect(shareDialog).toBeVisible();
    await chooseOption(leadPage, '#mode', /Selalu tampilkan versi aktif terbaru/);
    await shareDialog.getByRole('button', { name: 'Buat link', exact: true }).click();
    await expect(shareDialog.getByText('Link publik berhasil dibuat')).toBeVisible();
    shareUrl = await shareDialog.locator('input[readonly]').inputValue();
    expect(shareUrl).toContain('/s/');
    await shareDialog.getByRole('button', { name: 'Selesai', exact: true }).click();
    await expect(shareDialog).toBeHidden();
  });

  // 6. Publik membuka share link tanpa login; preview PDF harus siap.
  const publicContext = await browser.newContext({ baseURL: BASE_URL });
  const publicPage = await publicContext.newPage();

  await test.step('Publik membuka share link dan melihat preview versi 2', async () => {
    await publicPage.goto(shareUrl);
    await expect(publicPage.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(publicPage.getByText('Versi 2', { exact: true })).toBeVisible();
    await expect(publicPage.getByText('Edisi 2026', { exact: true })).toBeVisible();
    await expect(
      publicPage.getByText('Pembaruan Bab 1 dan studi kasus edisi 2026 (E2E).')
    ).toBeVisible();

    await expect
      .poll(
        async () => {
          await publicPage.reload();
          await publicPage.waitForLoadState('networkidle');
          return publicPage.locator('iframe[title^="Pratinjau"]').count();
        },
        { timeout: 60_000, intervals: [1500, 2000, 3000] }
      )
      .toBe(1);

    expect(await publicPage.locator('iframe[title^="Pratinjau"]').getAttribute('src')).toContain(
      '/api/public/share/'
    );
    await expect(publicPage.getByRole('button', { name: 'Unduh' })).toHaveCount(0);
  });

  await test.step('Asisten dapat melihat jejak merge request yang sudah digabung', async () => {
    await assistantPage.goto(workspaceUrl);
    await expect(assistantPage.getByText('Sudah digabung').first()).toBeVisible();
    await expect(assistantPage.getByText(itemTitle).first()).toBeVisible();
    await expect(assistantPage.getByText('Commit di MR ini (1)')).toBeVisible();
  });

  await test.step('Jejak audit menampilkan 10 log per halaman dengan navigasi cursor', async () => {
    await leadPage.goto('/dashboard/audit');
    const rows = leadPage.locator('tbody tr');
    await expect(rows).toHaveCount(10);
    await expect(leadPage.getByText(/Halaman/).first()).toContainText('1');
    const newestRowText = await rows.first().innerText();

    await leadPage.getByRole('button', { name: 'Berikutnya' }).click();
    await expect(leadPage).toHaveURL(/\/dashboard\/audit\?after=.+&page=2/);
    await expect(leadPage.getByText(/Halaman/).first()).toContainText('2');
    const secondPageCount = await rows.count();
    expect(secondPageCount).toBeGreaterThan(0);
    expect(secondPageCount).toBeLessThanOrEqual(10);

    await leadPage.getByRole('button', { name: 'Sebelumnya' }).click();
    await expect(leadPage).toHaveURL(/\/dashboard\/audit\?before=.+&page=1/);
    await expect(rows).toHaveCount(10);
    expect(await rows.first().innerText()).toBe(newestRowText);
  });

  console.log('\n================ HASIL E2E (data dibiarkan untuk dilihat) ================');
  console.log(`Modul      : ${title} (${code})`);
  console.log(`Modul URL  : ${moduleUrl}`);
  console.log(`Workspace  : ${workspaceUrl}`);
  console.log(`Versi terbit: ${versionUrl}`);
  console.log(`Share publik: ${shareUrl}`);
  console.log('Akun uji   :');
  for (const account of E2E_USERS) {
    console.log(`- ${account.email} / ${E2E_PASSWORD} (${account.role})`);
  }
  console.log('=========================================================================\n');

  await Promise.all([
    leadContext.close(),
    assistantContext.close(),
    reviewerContext.close(),
    publicContext.close()
  ]);
});
