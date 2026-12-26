/**
 * Academic years.
 *
 * The one stored spelling is "2026/2027". The app used to mix that with
 * "2026/27" (the seed and .env wrote the short form, Book a Bed sent the long
 * one), so a fee account and a booking for the same year did not match. Years
 * arriving from outside are normalised here before they are used as a key.
 *
 * Which year is *current* is decided by the database: the fee_settings row
 * with isCurrent = true. ACADEMIC_YEAR in .env only names the first row the
 * seed creates, and is the fallback while that table is still empty.
 */

const FALLBACK_ACADEMIC_YEAR = "2026/2027";

/** "2026/27" or "2026/2027" -> "2026/2027". null for anything else. */
function normaliseAcademicYear(value) {
  if (typeof value !== "string") return null;

  const match = /^(\d{4})\/(\d{2}|\d{4})$/.exec(value.trim());
  if (!match) return null;

  const start = match[1];
  const end = String(Number(start) + 1).padStart(4, "0");
  // The second half has to be the year after the first.
  if (match[2] !== end && match[2] !== end.slice(2)) return null;

  return `${start}/${end}`;
}

/** True only for the stored spelling, "2026/2027". */
function isAcademicYear(value) {
  return typeof value === "string" && normaliseAcademicYear(value) === value;
}

/** The year .env names, for seeding and for a database with no settings yet. */
function defaultAcademicYear() {
  return (
    normaliseAcademicYear(process.env.ACADEMIC_YEAR) || FALLBACK_ACADEMIC_YEAR
  );
}

/**
 * The year the hostel is currently billing for.
 *
 * @param {import("@prisma/client").PrismaClient} client prisma, or a $transaction client
 */
async function currentAcademicYear(client) {
  const setting = await client.feeSetting.findFirst({
    where: { isCurrent: true },
    select: { academicYear: true },
  });
  return setting ? setting.academicYear : defaultAcademicYear();
}

module.exports = {
  normaliseAcademicYear,
  isAcademicYear,
  defaultAcademicYear,
  currentAcademicYear,
};
