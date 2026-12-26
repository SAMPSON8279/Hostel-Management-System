const { afterEach, test } = require("node:test");
const assert = require("node:assert/strict");
const {
  normaliseAcademicYear,
  isAcademicYear,
  defaultAcademicYear,
  currentAcademicYear,
} = require("../app/Helper/academicYear");

const originalYear = process.env.ACADEMIC_YEAR;

afterEach(() => {
  if (originalYear === undefined) delete process.env.ACADEMIC_YEAR;
  else process.env.ACADEMIC_YEAR = originalYear;
});

const clientWith = (row) => ({ feeSetting: { findFirst: async () => row } });

test("both spellings of a year become the long one", () => {
  assert.equal(normaliseAcademicYear("2026/27"), "2026/2027");
  assert.equal(normaliseAcademicYear("2026/2027"), "2026/2027");
  assert.equal(normaliseAcademicYear("2099/00"), "2099/2100");
});

test("anything that is not a year is refused", () => {
  const bad = ["2026", "2026/2028", "2026/28", "2026-2027", "", null, undefined, 2026, ["2026/27"]];
  for (const value of bad) {
    assert.equal(normaliseAcademicYear(value), null, String(value));
  }
});

test("only the long spelling counts as already correct", () => {
  assert.equal(isAcademicYear("2026/2027"), true);
  assert.equal(isAcademicYear("2026/27"), false);
  assert.equal(isAcademicYear(" 2026/2027"), false);
});

test("the database decides the current year, and .env is only the fallback", async () => {
  process.env.ACADEMIC_YEAR = "2030/31";
  assert.equal(defaultAcademicYear(), "2030/2031");
  assert.equal(await currentAcademicYear(clientWith(null)), "2030/2031");
  assert.equal(
    await currentAcademicYear(clientWith({ academicYear: "2027/2028" })),
    "2027/2028"
  );
});
