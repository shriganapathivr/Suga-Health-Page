-- DropForeignKey
ALTER TABLE "Prescription" DROP CONSTRAINT "Prescription_doctorId_fkey";

-- AlterTable
ALTER TABLE "CarePatient" ADD COLUMN     "rxId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Prescription" ALTER COLUMN "doctorId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "CarePatient_rxId_key" ON "CarePatient"("rxId");

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
