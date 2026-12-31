const { Prisma } = require("@prisma/client");
const prisma = require("../prisma");
const { ROOM_TYPES } = require("../constants");
const { toDateOnly, fromDateOnly } = require("../Helper/dates");
const { roomTypeToPrisma, roomTypeToApi } = require("../Helper/enums");
const { isAcademicYear } = require("../Helper/academicYear");

const MAX_PRICE = new Prisma.Decimal(1000000);
const MAX_INSTALMENTS = 4;
const MAX_DAYS_BETWEEN = 365;

// Any fixed number works, as long as nothing else locks on the same one.
const CURRENT_YEAR_LOCK = 20260001;

const YEAR_ERROR = "academicYear must look like 2026/2027";
const NO_CURRENT_YEAR = "No current academic year is set";

/** Thrown for input the caller can correct; the message is shown to them. */
class InputError extends Error {}

function formatSetting(setting) {
  return {
    academicYear: setting.academicYear,
    instalmentCount: setting.instalmentCount,
    firstDueDate: fromDateOnly(setting.firstDueDate),
    daysBetweenInstalments: setting.daysBetweenInstalments,
  };
}

// Amounts go out as JSON numbers, like the rest of the fee API. This only
// converts the stored value; no arithmetic is ever done on the number.
function formatPrice(price) {
  return {
    roomType: roomTypeToApi(price.roomType),
    amount: price.amount.toNumber(),
  };
}

function findCurrentSetting() {
  return prisma.feeSetting.findFirst({ where: { isCurrent: true } });
}

function findPrices(academicYear) {
  return prisma.roomPrice.findMany({
    where: { academicYear },
    orderBy: { roomType: "asc" },
  });
}

function parseAcademicYear(value) {
  if (!isAcademicYear(value)) throw new InputError(YEAR_ERROR);
  return value;
}

/**
 * Reads a price without passing through floating point: the digits are
 * checked as text, then handed to Decimal.
 */
function parseAmount(value, roomType) {
  const text =
    typeof value === "number" || typeof value === "string"
      ? String(value).trim()
      : "";
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new InputError(
      `The price for ${roomType} must be a number with at most 2 decimals`
    );
  }

  const amount = new Prisma.Decimal(text);
  if (amount.lte(0) || amount.gt(MAX_PRICE)) {
    throw new InputError(
      `The price for ${roomType} must be above 0 and at most 1,000,000`
    );
  }
  return amount;
}

function parsePrices(prices) {
  if (!Array.isArray(prices) || prices.length === 0) {
    throw new InputError("prices must list at least one room type");
  }

  const seen = new Set();
  return prices.map((item) => {
    const roomType = item ? item.roomType : undefined;
    if (!ROOM_TYPES.includes(roomType)) {
      throw new InputError(`roomType must be one of: ${ROOM_TYPES.join(", ")}`);
    }
    if (seen.has(roomType)) {
      throw new InputError(`${roomType} is listed more than once`);
    }
    seen.add(roomType);

    return {
      roomType: roomTypeToPrisma(roomType),
      amount: parseAmount(item.amount, roomType),
    };
  });
}

/** toDateOnly rolls 2026-02-31 over to 3 March, so compare the round trip. */
function parseDueDate(value) {
  const date =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? toDateOnly(value)
      : null;
  if (!date || fromDateOnly(date) !== value) {
    throw new InputError("firstDueDate must be a real date like 2026-09-05");
  }
  return date;
}

function parseWholeNumber(value, name, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new InputError(`${name} must be a whole number from 1 to ${max}`);
  }
  return value;
}

function sendError(res, error, action) {
  if (error instanceof InputError) {
    return res.status(400).json({ error: error.message });
  }
  console.error(`Failed to ${action}:`, error);
  return res.status(500).json({ error: `Failed to ${action}` });
}

// GET /fees/settings/current - the year being billed and its instalment plan
exports.getCurrentSetting = async (req, res) => {
  try {
    const setting = await findCurrentSetting();
    if (!setting) {
      return res.status(404).json({ error: NO_CURRENT_YEAR });
    }
    res.status(200).json(formatSetting(setting));
  } catch (error) {
    sendError(res, error, "fetch the fee settings");
  }
};

/**
 * GET /fees/prices?academicYear=
 *
 * Defaults to the current year. A year nobody has priced yet is an empty
 * list, not an error: the booking screen shows "Price not set yet" for it.
 */
exports.getPrices = async (req, res) => {
  try {
    let academicYear;
    if (req.query.academicYear) {
      academicYear = parseAcademicYear(req.query.academicYear);
    } else {
      const setting = await findCurrentSetting();
      if (!setting) {
        return res.status(404).json({ error: NO_CURRENT_YEAR });
      }
      academicYear = setting.academicYear;
    }

    const prices = await findPrices(academicYear);
    res.status(200).json(prices.map(formatPrice));
  } catch (error) {
    sendError(res, error, "fetch the room prices");
  }
};

// GET /admin/fees/settings - every year, newest first
exports.getAllSettings = async (req, res) => {
  try {
    const settings = await prisma.feeSetting.findMany({
      orderBy: { academicYear: "desc" },
    });
    res.status(200).json(
      settings.map((setting) => ({
        ...formatSetting(setting),
        isCurrent: setting.isCurrent,
      }))
    );
  } catch (error) {
    sendError(res, error, "fetch the fee settings");
  }
};

/**
 * PUT /admin/fees/prices
 *
 * Room types left out of the body keep their price. Students who already
 * have a fee account are not re-billed.
 */
exports.savePrices = async (req, res) => {
  try {
    const academicYear = parseAcademicYear(req.body.academicYear);
    const prices = parsePrices(req.body.prices);

    await prisma.$transaction(
      prices.map(({ roomType, amount }) =>
        prisma.roomPrice.upsert({
          where: { academicYear_roomType: { academicYear, roomType } },
          create: { academicYear, roomType, amount },
          update: { amount },
        })
      )
    );

    const saved = await findPrices(academicYear);
    res.status(200).json({
      message: `Prices saved for ${academicYear}`,
      academicYear,
      prices: saved.map(formatPrice),
    });
  } catch (error) {
    sendError(res, error, "save the room prices");
  }
};

/**
 * PUT /admin/fees/settings
 *
 * Creates the year or updates it. There is no way to switch the current year
 * off, only to make another one current, so there is never a gap.
 */
exports.saveSetting = async (req, res) => {
  try {
    const { daysBetweenInstalments, makeCurrent = false } = req.body;

    const academicYear = parseAcademicYear(req.body.academicYear);
    if (typeof makeCurrent !== "boolean") {
      throw new InputError("makeCurrent must be true or false");
    }

    const data = {
      instalmentCount: parseWholeNumber(
        req.body.instalmentCount,
        "instalmentCount",
        MAX_INSTALMENTS
      ),
      firstDueDate: parseDueDate(req.body.firstDueDate),
    };
    // Left out: a new year takes the column default, an existing one keeps
    // what it has.
    if (daysBetweenInstalments !== undefined) {
      data.daysBetweenInstalments = parseWholeNumber(
        daysBetweenInstalments,
        "daysBetweenInstalments",
        MAX_DAYS_BETWEEN
      );
    }
    if (makeCurrent) data.isCurrent = true;

    const setting = await prisma.$transaction(async (tx) => {
      if (makeCurrent) {
        // Two admins switching to different years at once would each miss the
        // other's uncommitted row and leave two current. Make them take turns.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CURRENT_YEAR_LOCK})`;
        await tx.feeSetting.updateMany({
          where: { isCurrent: true, academicYear: { not: academicYear } },
          data: { isCurrent: false },
        });
      }
      return tx.feeSetting.upsert({
        where: { academicYear },
        create: { academicYear, ...data },
        update: data,
      });
    });

    res.status(200).json({
      message: `Fee settings saved for ${academicYear}`,
      setting: { ...formatSetting(setting), isCurrent: setting.isCurrent },
    });
  } catch (error) {
    sendError(res, error, "save the fee settings");
  }
};
