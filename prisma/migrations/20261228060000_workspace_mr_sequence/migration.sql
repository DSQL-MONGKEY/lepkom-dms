-- Nomor merge request per modul (!1, !2, ...). Backfill workspace lama menurut urutan pembuatan.
ALTER TABLE "RevisionWorkspace" ADD COLUMN "sequenceNo" INTEGER;

WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "moduleId" ORDER BY "createdAt", "id") AS rn
  FROM "RevisionWorkspace"
)
UPDATE "RevisionWorkspace" AS w
SET "sequenceNo" = ranked.rn
FROM ranked
WHERE w."id" = ranked."id";

ALTER TABLE "RevisionWorkspace" ALTER COLUMN "sequenceNo" SET NOT NULL;

CREATE UNIQUE INDEX "RevisionWorkspace_moduleId_sequenceNo_key"
  ON "RevisionWorkspace"("moduleId", "sequenceNo");
