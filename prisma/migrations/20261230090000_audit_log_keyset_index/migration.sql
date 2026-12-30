-- Keyset pagination audit trail: urutan terbaru (createdAt DESC, id DESC).
-- Index komposit menggantikan index createdAt tunggal karena createdAt adalah prefix-nya.
DROP INDEX IF EXISTS "AuditLog_createdAt_idx";

CREATE INDEX "AuditLog_createdAt_id_idx" ON "AuditLog"("createdAt" DESC, "id" DESC);
