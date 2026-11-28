-- CreateEnum
CREATE TYPE "BuffetCategory" AS ENUM ('CAKE_SWEETS', 'SAVORY', 'DRINKS', 'EQUIPMENT', 'OTHER');

-- CreateTable
CREATE TABLE "buffet_template" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceListFooter" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buffet_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buffet_template_item" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "category" "BuffetCategory" NOT NULL DEFAULT 'CAKE_SWEETS',
    "title" TEXT NOT NULL,
    "unit" TEXT,
    "quantityNeeded" INTEGER NOT NULL DEFAULT 1,
    "priceCents" INTEGER,
    "priceUnit" TEXT,
    "isDonationBased" BOOLEAN NOT NULL DEFAULT false,
    "showOnPriceList" BOOLEAN NOT NULL DEFAULT true,
    "allergenNote" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "buffet_template_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_buffet" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "templateId" TEXT,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "priceListFooter" TEXT,
    "allowExtraItems" BOOLEAN NOT NULL DEFAULT true,
    "revenueCents" INTEGER,
    "expensesCents" INTEGER,
    "cashIncomeEntryId" TEXT,
    "cashExpenseEntryId" TEXT,
    "settledAt" TIMESTAMP(3),
    "settledByUserId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_buffet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_buffet_item" (
    "id" TEXT NOT NULL,
    "buffetId" TEXT NOT NULL,
    "category" "BuffetCategory" NOT NULL DEFAULT 'CAKE_SWEETS',
    "title" TEXT NOT NULL,
    "unit" TEXT,
    "quantityNeeded" INTEGER NOT NULL DEFAULT 1,
    "priceCents" INTEGER,
    "priceUnit" TEXT,
    "isDonationBased" BOOLEAN NOT NULL DEFAULT false,
    "showOnPriceList" BOOLEAN NOT NULL DEFAULT true,
    "isExtraItem" BOOLEAN NOT NULL DEFAULT false,
    "allergenNote" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_buffet_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buffet_contribution" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "contributorUserId" TEXT,
    "contributorMemberId" TEXT,
    "contributorName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "brought" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buffet_contribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "buffet_template_clubId_idx" ON "buffet_template"("clubId");

-- CreateIndex
CREATE INDEX "buffet_template_teamId_idx" ON "buffet_template"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "buffet_template_teamId_name_key" ON "buffet_template"("teamId", "name");

-- CreateIndex
CREATE INDEX "buffet_template_item_templateId_sortOrder_idx" ON "buffet_template_item"("templateId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "event_buffet_eventId_key" ON "event_buffet"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "event_buffet_cashIncomeEntryId_key" ON "event_buffet"("cashIncomeEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "event_buffet_cashExpenseEntryId_key" ON "event_buffet"("cashExpenseEntryId");

-- CreateIndex
CREATE INDEX "event_buffet_clubId_idx" ON "event_buffet"("clubId");

-- CreateIndex
CREATE INDEX "event_buffet_teamId_idx" ON "event_buffet"("teamId");

-- CreateIndex
CREATE INDEX "event_buffet_item_buffetId_sortOrder_idx" ON "event_buffet_item"("buffetId", "sortOrder");

-- CreateIndex
CREATE INDEX "buffet_contribution_itemId_idx" ON "buffet_contribution"("itemId");

-- CreateIndex
CREATE INDEX "buffet_contribution_contributorUserId_idx" ON "buffet_contribution"("contributorUserId");

-- CreateIndex
CREATE INDEX "buffet_contribution_contributorMemberId_idx" ON "buffet_contribution"("contributorMemberId");

-- AddForeignKey
ALTER TABLE "buffet_template" ADD CONSTRAINT "buffet_template_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buffet_template" ADD CONSTRAINT "buffet_template_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buffet_template_item" ADD CONSTRAINT "buffet_template_item_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "buffet_template"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "buffet_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_cashIncomeEntryId_fkey" FOREIGN KEY ("cashIncomeEntryId") REFERENCES "team_cash_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet" ADD CONSTRAINT "event_buffet_cashExpenseEntryId_fkey" FOREIGN KEY ("cashExpenseEntryId") REFERENCES "team_cash_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_buffet_item" ADD CONSTRAINT "event_buffet_item_buffetId_fkey" FOREIGN KEY ("buffetId") REFERENCES "event_buffet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buffet_contribution" ADD CONSTRAINT "buffet_contribution_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "event_buffet_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buffet_contribution" ADD CONSTRAINT "buffet_contribution_contributorMemberId_fkey" FOREIGN KEY ("contributorMemberId") REFERENCES "team_member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
