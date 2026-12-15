DROP INDEX "SavedSearch_userId_name_key";
CREATE UNIQUE INDEX "SavedSearch_orgId_userId_name_key" ON "SavedSearch"("orgId", "userId", "name");
