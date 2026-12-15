ALTER TABLE "Watch" ADD COLUMN "burst_document_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "burst_notification_id" TEXT;
