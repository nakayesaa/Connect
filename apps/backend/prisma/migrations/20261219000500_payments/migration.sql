-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUND_REQUIRED', 'REFUND_PENDING', 'REFUNDED', 'REVIEW_REQUIRED');

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amountRupiah" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "snapToken" TEXT,
    "redirectUrl" TEXT,
    "checkoutExpiresAt" TIMESTAMP(3),
    "checkoutLeaseUntil" TIMESTAMP(3),
    "providerStatus" TEXT,
    "transactionId" TEXT,
    "paidAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_transactionId_key" ON "Payment"("transactionId");

-- CreateIndex
CREATE INDEX "Payment_planId_userId_createdAt_idx" ON "Payment"("planId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_planId_status_idx" ON "Payment"("planId", "status");

-- CreateIndex
CREATE INDEX "Payment_status_checkedAt_idx" ON "Payment"("status", "checkedAt");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_planId_userId_fkey" FOREIGN KEY ("planId", "userId") REFERENCES "Commitment"("planId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

