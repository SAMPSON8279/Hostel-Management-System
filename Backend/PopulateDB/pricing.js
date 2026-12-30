const prisma = require("../app/prisma");
const { toDateOnly } = require("../app/Helper/dates");
const { defaultAcademicYear } = require("../app/Helper/academicYear");

// SAMPLE VALUES, not real hostel prices. An administrator sets the real ones.
// Amounts are strings so they reach the DECIMAL column exactly.
const samplePrices = [
  { roomType: "Single_AC", amount: "6500.00" },
  { roomType: "Single_Non_Ac", amount: "5200.00" },
  { roomType: "Double_AC", amount: "4800.00" },
  { roomType: "Double_Non_Ac", amount: "3600.00" },
];

/**
 * Room prices and the instalment plan for the first academic year.
 *
 * Runs only while there are no fee settings at all. After that the database
 * decides which year is current and what a bed costs, so a re-run must not
 * bring back a price or a year an administrator has since changed.
 */
async function generatePricing() {
  const existing = await prisma.feeSetting.count();
  if (existing > 0) {
    console.log("Room prices and fee settings already set");
    return;
  }

  const academicYear = defaultAcademicYear();
  const startYear = academicYear.slice(0, 4);

  await prisma.$transaction([
    prisma.feeSetting.create({
      data: {
        academicYear,
        instalmentCount: 3,
        firstDueDate: toDateOnly(`${startYear}-09-05`),
        daysBetweenInstalments: 30,
        isCurrent: true,
      },
    }),
    prisma.roomPrice.createMany({
      data: samplePrices.map((price) => ({ academicYear, ...price })),
      skipDuplicates: true,
    }),
  ]);
  console.log("Room prices and fee settings initialized");
}

exports.generatePricing = generatePricing;
