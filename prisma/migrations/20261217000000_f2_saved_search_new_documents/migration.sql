ALTER TABLE "SavedSearch" ADD COLUMN "new_document_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
