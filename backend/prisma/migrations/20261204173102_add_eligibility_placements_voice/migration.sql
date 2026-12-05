-- CreateEnum
CREATE TYPE "EligibilityVerdict" AS ENUM ('ELIGIBLE', 'NOT_ELIGIBLE', 'NEEDS_VERIFICATION');

-- CreateEnum
CREATE TYPE "OpportunityPaidStatus" AS ENUM ('PAID', 'UNPAID', 'STIPEND_UNKNOWN');

-- CreateEnum
CREATE TYPE "PlacementPipelineStage" AS ENUM ('ANNOUNCED', 'REGISTRATION_OPEN', 'REGISTERED', 'SHORTLISTED', 'ONLINE_ASSESSMENT', 'TECHNICAL_INTERVIEW', 'HR_INTERVIEW', 'SELECTED', 'OFFER_RECEIVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "PlacementRoundType" AS ENUM ('ONLINE_ASSESSMENT', 'TECHNICAL_INTERVIEW', 'HR_INTERVIEW', 'GROUP_DISCUSSION', 'MANAGERIAL', 'OTHER');

-- CreateEnum
CREATE TYPE "PlacementRoundResult" AS ENUM ('SCHEDULED', 'PENDING', 'PASSED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VoiceMessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateTable
CREATE TABLE "StudentProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "degree" TEXT,
    "branch" TEXT,
    "college" TEXT,
    "graduationYear" INTEGER,
    "cgpa" DOUBLE PRECISION,
    "cgpaScale" DOUBLE PRECISION NOT NULL DEFAULT 10.0,
    "activeBacklogs" INTEGER NOT NULL DEFAULT 0,
    "backlogHistoryCount" INTEGER NOT NULL DEFAULT 0,
    "technicalSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "certifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "projects" JSONB,
    "internshipExperience" JSONB,
    "preferredRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredWorkMode" "WorkMode",
    "paidInternshipOnly" BOOLEAN NOT NULL DEFAULT true,
    "minExpectedStipend" INTEGER,
    "stipendCurrency" TEXT NOT NULL DEFAULT 'INR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'PASTED',
    "applicationUrl" TEXT,
    "rawDescription" TEXT,
    "jobType" "JobType" NOT NULL DEFAULT 'INTERNSHIP',
    "allowedDegrees" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allowedBranches" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allowedGradYears" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "minCgpa" DOUBLE PRECISION,
    "maxBacklogsAllowed" INTEGER,
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "experienceRequired" TEXT,
    "minExperienceMonths" INTEGER,
    "internshipDuration" TEXT,
    "durationMonths" INTEGER,
    "stipendText" TEXT,
    "stipendMin" INTEGER,
    "stipendMax" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "paidStatus" "OpportunityPaidStatus" NOT NULL DEFAULT 'STIPEND_UNKNOWN',
    "location" TEXT,
    "workMode" "WorkMode",
    "deadline" TIMESTAMP(3),
    "isSaved" BOOLEAN NOT NULL DEFAULT true,
    "linkedApplicationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Opportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EligibilityCheck" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentProfileId" TEXT,
    "opportunityId" TEXT,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "overallScore" INTEGER NOT NULL,
    "verdict" "EligibilityVerdict" NOT NULL,
    "degreeCompatible" TEXT NOT NULL,
    "gradYearCompatible" TEXT NOT NULL,
    "cgpaCompatible" TEXT NOT NULL,
    "skillsMatchPercent" INTEGER NOT NULL,
    "experienceCompatible" TEXT NOT NULL,
    "backlogCompatible" TEXT NOT NULL,
    "paidClassification" "OpportunityPaidStatus" NOT NULL,
    "matchedSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missingSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missingPreferredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "failedRequirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verificationNeededItems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendedImprovements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "breakdown" JSONB NOT NULL,
    "snapshotOpportunity" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusPlacement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "companyLogoUrl" TEXT,
    "jobRole" TEXT NOT NULL,
    "jobDescription" TEXT,
    "jobType" "JobType" NOT NULL DEFAULT 'FULL_TIME',
    "salaryCtc" TEXT,
    "stipend" TEXT,
    "stipendAmount" INTEGER,
    "eligibleDegrees" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "eligibleBranches" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "minCgpa" DOUBLE PRECISION,
    "graduationYear" INTEGER,
    "maxBacklogs" INTEGER,
    "backlogCriteriaText" TEXT,
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "registrationOpenAt" TIMESTAMP(3),
    "registrationDeadline" TIMESTAMP(3),
    "offerDeadline" TIMESTAMP(3),
    "applicationUrl" TEXT,
    "officialSource" TEXT,
    "officialNoticeUrl" TEXT,
    "isVerifiedAnnouncement" BOOLEAN NOT NULL DEFAULT true,
    "placementStatus" "PlacementPipelineStage" NOT NULL DEFAULT 'ANNOUNCED',
    "notes" TEXT,
    "linkedApplicationId" TEXT,
    "dedupeHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampusPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusPlacementRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "roundName" TEXT NOT NULL,
    "roundType" "PlacementRoundType" NOT NULL,
    "roundNumber" INTEGER NOT NULL DEFAULT 1,
    "scheduledAt" TIMESTAMP(3),
    "locationOrLink" TEXT,
    "result" "PlacementRoundResult" NOT NULL DEFAULT 'SCHEDULED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampusPlacementRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceConversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'CareerTrack Voice Session',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VoiceConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "VoiceMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "inputMode" TEXT NOT NULL DEFAULT 'VOICE',
    "modelUsed" TEXT,
    "suggestedAction" JSONB,
    "toolsUsed" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_userId_key" ON "StudentProfile"("userId");

-- CreateIndex
CREATE INDEX "StudentProfile_userId_idx" ON "StudentProfile"("userId");

-- CreateIndex
CREATE INDEX "Opportunity_userId_paidStatus_idx" ON "Opportunity"("userId", "paidStatus");

-- CreateIndex
CREATE INDEX "Opportunity_userId_createdAt_idx" ON "Opportunity"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "EligibilityCheck_userId_createdAt_idx" ON "EligibilityCheck"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "EligibilityCheck_userId_verdict_idx" ON "EligibilityCheck"("userId", "verdict");

-- CreateIndex
CREATE INDEX "CampusPlacement_userId_placementStatus_idx" ON "CampusPlacement"("userId", "placementStatus");

-- CreateIndex
CREATE INDEX "CampusPlacement_userId_registrationDeadline_idx" ON "CampusPlacement"("userId", "registrationDeadline");

-- CreateIndex
CREATE UNIQUE INDEX "CampusPlacement_userId_dedupeHash_key" ON "CampusPlacement"("userId", "dedupeHash");

-- CreateIndex
CREATE INDEX "CampusPlacementRound_userId_scheduledAt_idx" ON "CampusPlacementRound"("userId", "scheduledAt");

-- CreateIndex
CREATE INDEX "CampusPlacementRound_placementId_roundNumber_idx" ON "CampusPlacementRound"("placementId", "roundNumber");

-- CreateIndex
CREATE INDEX "VoiceConversation_userId_updatedAt_idx" ON "VoiceConversation"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "VoiceMessage_conversationId_createdAt_idx" ON "VoiceMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "VoiceMessage_userId_createdAt_idx" ON "VoiceMessage"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityCheck" ADD CONSTRAINT "EligibilityCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityCheck" ADD CONSTRAINT "EligibilityCheck_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityCheck" ADD CONSTRAINT "EligibilityCheck_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusPlacement" ADD CONSTRAINT "CampusPlacement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusPlacementRound" ADD CONSTRAINT "CampusPlacementRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusPlacementRound" ADD CONSTRAINT "CampusPlacementRound_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "CampusPlacement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceConversation" ADD CONSTRAINT "VoiceConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceMessage" ADD CONSTRAINT "VoiceMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "VoiceConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceMessage" ADD CONSTRAINT "VoiceMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
