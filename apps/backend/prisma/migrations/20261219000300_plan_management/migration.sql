-- CreateEnum
CREATE TYPE "PlanCategory" AS ENUM ('SPORTS', 'WORKSHOPS', 'TRIPS', 'CAMPUS', 'GROUP_PURCHASE', 'OTHER');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'OPEN_INTEREST', 'PAYMENT_OPEN', 'CONFIRMED', 'EXPIRED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "category" "PlanCategory" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "coverPath" TEXT,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "organizerId" TEXT,
ADD COLUMN     "paymentDeadline" TIMESTAMP(3),
ADD COLUMN     "startsAt" TIMESTAMP(3),
ADD COLUMN     "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT';

-- CreateIndex
CREATE INDEX "Campaign_organizerId_createdAt_idx" ON "Campaign"("organizerId", "createdAt");

-- CreateIndex
CREATE INDEX "Campaign_status_category_createdAt_idx" ON "Campaign"("status", "category", "createdAt");

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

