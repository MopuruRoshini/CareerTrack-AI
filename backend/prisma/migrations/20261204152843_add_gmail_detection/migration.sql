-- CreateEnum
CREATE TYPE "GmailConnectionStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'EXPIRED', 'ERROR');

-- CreateEnum
CREATE TYPE "GmailSyncType" AS ENUM ('INITIAL', 'INCREMENTAL', 'MANUAL', 'WEBHOOK', 'SCHEDULED');

-- CreateEnum
CREATE TYPE "GmailSyncStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "DetectionConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "EmailDetectionStatus" AS ENUM ('AUTO_CREATED', 'UPDATED_EXISTING', 'PENDING_VERIFICATION', 'APPROVED', 'DISMISSED', 'DUPLICATE_IGNORED');

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "detectedAt" TIMESTAMP(3),
ADD COLUMN     "externalReferenceId" TEXT,
ADD COLUMN     "isAutoDetected" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GmailAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "encryptedAccessToken" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT NOT NULL,
    "status" "GmailConnectionStatus" NOT NULL DEFAULT 'CONNECTED',
    "lastHistoryId" TEXT,
    "watchExpiration" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailSyncHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gmailAccountId" TEXT NOT NULL,
    "syncType" "GmailSyncType" NOT NULL DEFAULT 'MANUAL',
    "status" "GmailSyncStatus" NOT NULL DEFAULT 'RUNNING',
    "emailsScanned" INTEGER NOT NULL DEFAULT 0,
    "applicationsCreated" INTEGER NOT NULL DEFAULT 0,
    "applicationsUpdated" INTEGER NOT NULL DEFAULT 0,
    "pendingVerificationCount" INTEGER NOT NULL DEFAULT 0,
    "duplicatesIgnored" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "GmailSyncHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessedMessageId" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "threadId" TEXT,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessedMessageId_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDetection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "applicationId" TEXT,
    "gmailMessageId" TEXT NOT NULL,
    "threadId" TEXT,
    "senderEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "snippet" TEXT,
    "detectedEventType" TEXT NOT NULL,
    "confidence" "DetectionConfidence" NOT NULL,
    "confidenceScore" INTEGER NOT NULL DEFAULT 0,
    "status" "EmailDetectionStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "extractedData" JSONB NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailDetection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationEmailEvidence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "threadId" TEXT,
    "senderEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "detectedStage" TEXT NOT NULL,
    "snippet" TEXT,
    "referenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationEmailEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GmailAccount_userId_key" ON "GmailAccount"("userId");

-- CreateIndex
CREATE INDEX "GmailAccount_email_idx" ON "GmailAccount"("email");

-- CreateIndex
CREATE INDEX "GmailAccount_status_idx" ON "GmailAccount"("status");

-- CreateIndex
CREATE INDEX "GmailSyncHistory_userId_startedAt_idx" ON "GmailSyncHistory"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "GmailSyncHistory_gmailAccountId_idx" ON "GmailSyncHistory"("gmailAccountId");

-- CreateIndex
CREATE INDEX "ProcessedMessageId_userId_idx" ON "ProcessedMessageId"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessedMessageId_userId_gmailMessageId_key" ON "ProcessedMessageId"("userId", "gmailMessageId");

-- CreateIndex
CREATE INDEX "EmailDetection_userId_status_receivedAt_idx" ON "EmailDetection"("userId", "status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDetection_userId_gmailMessageId_key" ON "EmailDetection"("userId", "gmailMessageId");

-- CreateIndex
CREATE INDEX "ApplicationEmailEvidence_applicationId_receivedAt_idx" ON "ApplicationEmailEvidence"("applicationId", "receivedAt");

-- CreateIndex
CREATE INDEX "ApplicationEmailEvidence_userId_idx" ON "ApplicationEmailEvidence"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationEmailEvidence_userId_applicationId_gmailMessageI_key" ON "ApplicationEmailEvidence"("userId", "applicationId", "gmailMessageId");

-- CreateIndex
CREATE INDEX "Application_userId_isAutoDetected_idx" ON "Application"("userId", "isAutoDetected");

-- AddForeignKey
ALTER TABLE "GmailAccount" ADD CONSTRAINT "GmailAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailSyncHistory" ADD CONSTRAINT "GmailSyncHistory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailSyncHistory" ADD CONSTRAINT "GmailSyncHistory_gmailAccountId_fkey" FOREIGN KEY ("gmailAccountId") REFERENCES "GmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessedMessageId" ADD CONSTRAINT "ProcessedMessageId_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDetection" ADD CONSTRAINT "EmailDetection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDetection" ADD CONSTRAINT "EmailDetection_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEmailEvidence" ADD CONSTRAINT "ApplicationEmailEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEmailEvidence" ADD CONSTRAINT "ApplicationEmailEvidence_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
