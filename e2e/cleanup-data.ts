import { prisma } from '../src/lib/db';

/**
 * Menghapus hanya data demo yang dibuat oleh E2E (kode modul diawali "E2E-").
 * Modul asli seperti MK-GOLANG dan user non-E2E tidak disentuh.
 */
export async function cleanupE2eDemoData(): Promise<number> {
  const modules = await prisma.module.findMany({
    where: { code: { startsWith: 'E2E-' } },
    select: { id: true }
  });
  const moduleIds = modules.map((item) => item.id);
  if (moduleIds.length === 0) return 0;

  const workspaces = await prisma.revisionWorkspace.findMany({
    where: { moduleId: { in: moduleIds } },
    select: { id: true }
  });
  const workspaceIds = workspaces.map((item) => item.id);

  const [submissions, candidates, versions] = await Promise.all([
    prisma.submission.findMany({
      where: { workItem: { workspaceId: { in: workspaceIds } } },
      select: { sourceFileId: true }
    }),
    prisma.releaseCandidate.findMany({
      where: { workspaceId: { in: workspaceIds } },
      select: { sourceFileId: true }
    }),
    prisma.moduleVersion.findMany({
      where: { moduleId: { in: moduleIds } },
      select: { sourceFileId: true }
    })
  ]);

  const sourceFileIds = [
    ...new Set([
      ...submissions.map((item) => item.sourceFileId),
      ...candidates.map((item) => item.sourceFileId),
      ...versions.map((item) => item.sourceFileId)
    ])
  ];
  const sourceFiles = await prisma.fileObject.findMany({
    where: { id: { in: sourceFileIds } },
    select: { id: true, previewId: true }
  });
  const allFileIds = [
    ...new Set([
      ...sourceFiles.map((item) => item.id),
      ...sourceFiles.map((item) => item.previewId).filter((id): id is string => Boolean(id))
    ])
  ];

  await prisma.$transaction(async (tx) => {
    await tx.shareLink.deleteMany({ where: { moduleId: { in: moduleIds } } });
    // Cascade: WorkspaceMember, WorkItem, Submission, Review, ReleaseCandidate.
    await tx.revisionWorkspace.deleteMany({ where: { moduleId: { in: moduleIds } } });
    await tx.moduleVersion.deleteMany({ where: { moduleId: { in: moduleIds } } });
    await tx.module.deleteMany({ where: { id: { in: moduleIds } } });
    if (allFileIds.length > 0) {
      await tx.fileObject.deleteMany({ where: { id: { in: allFileIds } } });
    }
  });

  return moduleIds.length;
}
