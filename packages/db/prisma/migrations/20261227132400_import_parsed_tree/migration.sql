-- AlterTable
ALTER TABLE "imports" ADD COLUMN     "parsed" JSONB,
ALTER COLUMN "file_key" DROP NOT NULL;
