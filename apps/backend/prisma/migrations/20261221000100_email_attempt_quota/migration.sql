CREATE TABLE "EmailAttempt" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmailAttempt_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmailAttempt_createdAt_idx" ON "EmailAttempt"("createdAt");
