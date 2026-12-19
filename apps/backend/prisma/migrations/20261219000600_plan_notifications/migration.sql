-- CreateEnum
CREATE TYPE "PlanNotificationKind" AS ENUM ('PAYMENT_OPEN', 'PAYMENT_RECEIVED', 'CONFIRMED', 'EXPIRED', 'CANCELLED', 'REFUNDED');

-- CreateTable
CREATE TABLE "PlanNotification" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "PlanNotificationKind" NOT NULL,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanNotification_sentAt_availableAt_idx" ON "PlanNotification"("sentAt", "availableAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlanNotification_planId_userId_kind_key" ON "PlanNotification"("planId", "userId", "kind");

-- AddForeignKey
ALTER TABLE "PlanNotification" ADD CONSTRAINT "PlanNotification_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanNotification" ADD CONSTRAINT "PlanNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Queue the payment-opening notification for plans that reached their target before this migration.
INSERT INTO "PlanNotification" ("id", "planId", "userId", "kind")
SELECT gen_random_uuid()::text, recipient."planId", recipient."userId", 'PAYMENT_OPEN'::"PlanNotificationKind"
FROM (
    SELECT p.id AS "planId", p."organizerId" AS "userId"
    FROM "Campaign" p
    WHERE p.status = 'PAYMENT_OPEN' AND p."paymentDeadline" > CURRENT_TIMESTAMP AND p."organizerId" IS NOT NULL
    UNION
    SELECT c."planId", c."userId"
    FROM "Commitment" c JOIN "Campaign" p ON p.id = c."planId"
    WHERE p.status = 'PAYMENT_OPEN' AND p."paymentDeadline" > CURRENT_TIMESTAMP
) AS recipient
ON CONFLICT ("planId", "userId", "kind") DO NOTHING;
