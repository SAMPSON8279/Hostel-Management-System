-- CreateTable
CREATE TABLE "room_prices" (
    "id" SERIAL NOT NULL,
    "academicYear" VARCHAR(16) NOT NULL,
    "roomType" "enum_rooms_type" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "room_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_settings" (
    "id" SERIAL NOT NULL,
    "academicYear" VARCHAR(16) NOT NULL,
    "instalmentCount" INTEGER NOT NULL,
    "firstDueDate" DATE NOT NULL,
    "daysBetweenInstalments" INTEGER NOT NULL DEFAULT 30,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "room_prices_academicYear_roomType_key" ON "room_prices"("academicYear", "roomType");

-- CreateIndex
CREATE UNIQUE INDEX "fee_settings_academicYear_key" ON "fee_settings"("academicYear");
