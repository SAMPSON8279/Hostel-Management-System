const { Prisma } = require("@prisma/client");
const { roomTypeToApi } = require("./enums");

const PESEWAS_PER_CEDI = 100;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** An error the booking controller answers with 409 and this message. */
function conflict(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

/**
 * Splits a fee into equal instalments that add up to it exactly. Whatever
 * does not divide goes on the last one: 1,000.00 in 3 is 333.33, 333.33,
 * 333.34. Works in whole pesewas, so nothing is ever rounded.
 *
 * @param {object} plan
 * @param {Prisma.Decimal|string|number} plan.totalFee
 * @param {number} plan.instalmentCount
 * @param {Date} plan.firstDueDate            UTC midnight, as a DATE column reads
 * @param {number} plan.daysBetweenInstalments
 */
function buildInstalments({
  totalFee,
  instalmentCount,
  firstDueDate,
  daysBetweenInstalments,
}) {
  const total = new Prisma.Decimal(totalFee).times(PESEWAS_PER_CEDI).toNumber();
  const share = Math.floor(total / instalmentCount);
  const last = total - share * (instalmentCount - 1);

  return Array.from({ length: instalmentCount }, (_, index) => ({
    sequence: index + 1,
    dueDate: new Date(
      firstDueDate.getTime() + index * daysBetweenInstalments * MS_PER_DAY
    ),
    amount: new Prisma.Decimal(
      index === instalmentCount - 1 ? last : share
    ).div(PESEWAS_PER_CEDI),
  }));
}

/**
 * Bills a student for a bed: one fee account for the year, split by that
 * year's instalment plan. An account that already exists is left alone.
 *
 * Throws a 409 when the year has no price for the room type, or no plan. Must
 * be given the approval's transaction client, so that undoes the approval.
 */
async function createFeeAccount(tx, { userId, academicYear, roomType }) {
  const price = await tx.roomPrice.findUnique({
    where: { academicYear_roomType: { academicYear, roomType } },
  });
  if (!price) {
    throw conflict(
      `No price is set for ${roomTypeToApi(roomType)} in ${academicYear}. ` +
        "Set it under Fees & Pricing first."
    );
  }

  const existing = await tx.feeAccount.findUnique({
    where: { userId_academicYear: { userId, academicYear } },
    select: { id: true },
  });
  if (existing) return;

  const setting = await tx.feeSetting.findUnique({ where: { academicYear } });
  if (!setting) {
    throw conflict(
      `No instalment plan is set for ${academicYear}. ` +
        "Set it under Fees & Pricing first."
    );
  }

  await tx.feeAccount.create({
    data: {
      userId,
      academicYear,
      totalFee: price.amount,
      instalments: {
        create: buildInstalments({ totalFee: price.amount, ...setting }),
      },
    },
  });
}

/**
 * Undoes the billing when a student gives up a bed. An account nobody has
 * paid into is deleted; one holding a payment is kept, because whether to
 * refund it is for a person to decide.
 *
 * @returns {Promise<boolean>} true when an account was kept
 */
async function removeUnpaidFeeAccount(tx, { userId, academicYear }) {
  const account = await tx.feeAccount.findUnique({
    where: { userId_academicYear: { userId, academicYear } },
    select: { id: true },
  });
  if (!account) return false;

  // Lock the instalments while deciding, so a payment recorded at the same
  // moment cannot be deleted along with the account.
  const instalments = await tx.$queryRaw`
    SELECT "paidOn" FROM "fee_instalments"
    WHERE "accountId" = ${account.id}
    FOR UPDATE`;
  if (instalments.some((instalment) => instalment.paidOn)) return true;

  await tx.feeAccount.delete({ where: { id: account.id } });
  return false;
}

module.exports = { buildInstalments, createFeeAccount, removeUnpaidFeeAccount };
