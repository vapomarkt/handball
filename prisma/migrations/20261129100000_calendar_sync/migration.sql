-- CreateEnum
CREATE TYPE "ExternalCalendarProvider" AS ENUM ('GOOGLE', 'MICROSOFT');

-- CreateEnum
CREATE TYPE "ExternalCalendarConnectionStatus" AS ENUM ('ACTIVE', 'REAUTH_REQUIRED', 'ERROR', 'DISCONNECTED');

-- AlterTable
ALTER TABLE "user_onboarding_state" ADD COLUMN "calendarPromptDismissed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "user_calendar_settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feedTokenHash" TEXT NOT NULL,
    "feedTokenEncrypted" TEXT NOT NULL,
    "selectedTeamIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "includeTraining" BOOLEAN NOT NULL DEFAULT true,
    "includeMatch" BOOLEAN NOT NULL DEFAULT true,
    "includeTournament" BOOLEAN NOT NULL DEFAULT true,
    "includeClubEvent" BOOLEAN NOT NULL DEFAULT true,
    "includeDuties" BOOLEAN NOT NULL DEFAULT true,
    "includeBuffetNotes" BOOLEAN NOT NULL DEFAULT true,
    "blockFromMeetingTime" BOOLEAN NOT NULL DEFAULT true,
    "hideDeclinedEvents" BOOLEAN NOT NULL DEFAULT true,
    "reminderMinutes" INTEGER,
    "emailShortNoticeChanges" BOOLEAN NOT NULL DEFAULT true,
    "feedLastAccessedAt" TIMESTAMP(3),
    "feedAccessCount" INTEGER NOT NULL DEFAULT 0,
    "feedRotatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_calendar_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_calendar_feed" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "feedTokenHash" TEXT NOT NULL,
    "feedTokenEncrypted" TEXT NOT NULL,
    "includeTraining" BOOLEAN NOT NULL DEFAULT false,
    "includeMatch" BOOLEAN NOT NULL DEFAULT true,
    "includeTournament" BOOLEAN NOT NULL DEFAULT true,
    "includeClubEvent" BOOLEAN NOT NULL DEFAULT true,
    "blockFromMeetingTime" BOOLEAN NOT NULL DEFAULT false,
    "lastAccessedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_calendar_feed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_calendar_connection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "ExternalCalendarProvider" NOT NULL,
    "status" "ExternalCalendarConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "externalAccountEmail" TEXT,
    "externalCalendarId" TEXT,
    "externalCalendarName" TEXT NOT NULL DEFAULT 'ThrowOff',
    "accessTokenEncrypted" TEXT NOT NULL,
    "refreshTokenEncrypted" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "grantedScopes" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "consecutiveErrors" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "external_calendar_connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_calendar_event_mapping" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "externalEventId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "external_calendar_event_mapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_oauth_state" (
    "id" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "ExternalCalendarProvider" NOT NULL,
    "codeVerifierEncrypted" TEXT NOT NULL,
    "returnTarget" TEXT NOT NULL DEFAULT 'web',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_oauth_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_calendar_settings_userId_key" ON "user_calendar_settings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_calendar_settings_feedTokenHash_key" ON "user_calendar_settings"("feedTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "team_calendar_feed_teamId_key" ON "team_calendar_feed"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "team_calendar_feed_feedTokenHash_key" ON "team_calendar_feed"("feedTokenHash");

-- CreateIndex
CREATE INDEX "team_calendar_feed_clubId_idx" ON "team_calendar_feed"("clubId");

-- CreateIndex
CREATE INDEX "external_calendar_connection_status_idx" ON "external_calendar_connection"("status");

-- CreateIndex
CREATE UNIQUE INDEX "external_calendar_connection_userId_provider_key" ON "external_calendar_connection"("userId", "provider");

-- CreateIndex
CREATE INDEX "external_calendar_event_mapping_connectionId_idx" ON "external_calendar_event_mapping"("connectionId");

-- CreateIndex
CREATE UNIQUE INDEX "external_calendar_event_mapping_connectionId_sourceKey_key" ON "external_calendar_event_mapping"("connectionId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_oauth_state_stateHash_key" ON "calendar_oauth_state"("stateHash");

-- CreateIndex
CREATE INDEX "calendar_oauth_state_expiresAt_idx" ON "calendar_oauth_state"("expiresAt");

-- AddForeignKey
ALTER TABLE "user_calendar_settings" ADD CONSTRAINT "user_calendar_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_calendar_feed" ADD CONSTRAINT "team_calendar_feed_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_calendar_feed" ADD CONSTRAINT "team_calendar_feed_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_calendar_connection" ADD CONSTRAINT "external_calendar_connection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_calendar_event_mapping" ADD CONSTRAINT "external_calendar_event_mapping_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "external_calendar_connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_oauth_state" ADD CONSTRAINT "calendar_oauth_state_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
