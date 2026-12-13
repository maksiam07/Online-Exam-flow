-- CreateTable
CREATE TABLE "AnswerPhoto" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/webp',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnswerPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnswerPhoto_answerId_createdAt_idx" ON "AnswerPhoto"("answerId", "createdAt");

-- AddForeignKey
ALTER TABLE "AnswerPhoto" ADD CONSTRAINT "AnswerPhoto_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "Answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written CHECK (Prisma does not model CHECK constraints): bounded, consistent sizes.
ALTER TABLE "AnswerPhoto" ADD CONSTRAINT "AnswerPhoto_sane_size"
  CHECK ("width" > 0 AND "height" > 0 AND "sizeBytes" > 0 AND "sizeBytes" <= 2097152 AND "sizeBytes" = octet_length("data"));
