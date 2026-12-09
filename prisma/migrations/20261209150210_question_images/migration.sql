-- AlterTable
ALTER TABLE "ExamQuestion" ADD COLUMN     "imageId" TEXT;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "imageAlt" TEXT,
ADD COLUMN     "imageId" TEXT;

-- CreateTable
CREATE TABLE "QuestionImage" (
    "id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/webp',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestionImage_uploadedById_idx" ON "QuestionImage"("uploadedById");

-- CreateIndex
CREATE INDEX "QuestionImage_createdAt_idx" ON "QuestionImage"("createdAt");

-- CreateIndex
CREATE INDEX "ExamQuestion_imageId_idx" ON "ExamQuestion"("imageId");

-- CreateIndex
CREATE INDEX "Question_imageId_idx" ON "Question"("imageId");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "QuestionImage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "QuestionImage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionImage" ADD CONSTRAINT "QuestionImage_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity rules for question pictures (Phase 10). Prisma does not model CHECK constraints,
-- so they live here; `prisma migrate diff` ignores them, so they cause no drift.

-- A stored picture has real dimensions and fits the 2 MB ceiling (uploads are re-encoded to
-- WebP of at most 1600 px, normally well under 500 KB).
ALTER TABLE "QuestionImage" ADD CONSTRAINT "QuestionImage_sane_size"
  CHECK ("width" > 0 AND "height" > 0 AND "sizeBytes" > 0 AND "sizeBytes" <= 2097152
         AND "sizeBytes" = octet_length("data"));

-- A question picture always has a description for screen readers, and a description never
-- exists without a picture.
ALTER TABLE "Question" ADD CONSTRAINT "Question_image_has_alt"
  CHECK (("imageId" IS NULL) = ("imageAlt" IS NULL));
