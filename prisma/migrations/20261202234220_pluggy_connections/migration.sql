-- AlterTable
ALTER TABLE "Account" ADD COLUMN "externalBalanceAt" DATETIME;
ALTER TABLE "Account" ADD COLUMN "externalBalanceCents" INTEGER;

-- CreateTable
CREATE TABLE "BankConnection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'PLUGGY',
    "providerItemId" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "institutionName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastSyncAt" DATETIME,
    "lastSyncError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BankConnection_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BankConnection_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_accountId_key" ON "BankConnection"("accountId");

-- CreateIndex
CREATE INDEX "BankConnection_householdId_idx" ON "BankConnection"("householdId");

-- CreateIndex
CREATE INDEX "BankConnection_providerItemId_idx" ON "BankConnection"("providerItemId");

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_provider_providerItemId_providerAccountId_key" ON "BankConnection"("provider", "providerItemId", "providerAccountId");
