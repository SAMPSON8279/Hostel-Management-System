const { skip, startApi } = require("./helpers");
const { after, before, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../app/prisma");

// Far-future years, so nothing here collides with real settings.
const YEAR = "2081/2082";
const NEXT_YEAR = "2082/2083";
const ADMIN = "PRICING-ADMIN";
const STUDENT = "PRICING-STUDENT";

describe("price and fee setting endpoints", { skip }, () => {
  let api;
  let previouslyCurrent;

  async function cleanUp() {
    const academicYear = { in: [YEAR, NEXT_YEAR] };
    await prisma.feeSetting.deleteMany({ where: { academicYear } });
    await prisma.roomPrice.deleteMany({ where: { academicYear } });
    await prisma.user.deleteMany({ where: { id: { in: [ADMIN, STUDENT] } } });
  }

  before(async () => {
    await cleanUp();
    previouslyCurrent = await prisma.feeSetting.findFirst({
      where: { isCurrent: true },
    });
    for (const [id, name] of [[1, "user"], [2, "admin"]]) {
      await prisma.role.upsert({ where: { id }, create: { id, name }, update: {} });
    }
    await prisma.user.create({ data: { id: ADMIN, roles: { create: { roleId: 2 } } } });
    await prisma.user.create({ data: { id: STUDENT, roles: { create: { roleId: 1 } } } });
    api = await startApi(require("../app/routes/fee.routes"));
  });

  after(async () => {
    await cleanUp();
    if (previouslyCurrent) {
      await prisma.feeSetting.update({
        where: { id: previouslyCurrent.id },
        data: { isCurrent: true },
      });
    }
    await api.close();
    await prisma.$disconnect();
  });

  const setting = (overrides = {}) => ({
    academicYear: YEAR,
    instalmentCount: 3,
    firstDueDate: "2081-09-05",
    daysBetweenInstalments: 45,
    ...overrides,
  });
  const putSetting = (body, as = ADMIN) =>
    api.request("PUT", "/admin/fees/settings", { as, body });
  const putPrices = (body, as = ADMIN) =>
    api.request("PUT", "/admin/fees/prices", { as, body });

  test("an admin saves prices and a student reads them back", async () => {
    const prices = [
      { roomType: "Single-AC", amount: 6500 },
      { roomType: "Double-AC", amount: "4799.99" },
    ];
    const saved = await putPrices({ academicYear: YEAR, prices });
    assert.equal(saved.status, 200);

    const read = await api.request("GET", `/fees/prices?academicYear=${YEAR}`, { as: STUDENT });
    assert.equal(read.status, 200);
    assert.deepEqual(read.body, [
      { roomType: "Single-AC", amount: 6500 },
      { roomType: "Double-AC", amount: 4799.99 },
    ]);
  });

  test("changing one price leaves the others alone", async () => {
    await putPrices({ academicYear: YEAR, prices: [{ roomType: "Single-AC", amount: 7000 }] });
    const read = await api.request("GET", `/fees/prices?academicYear=${YEAR}`, { as: STUDENT });
    assert.deepEqual(read.body.map((p) => p.amount), [7000, 4799.99]);
  });

  test("one bad price in the list saves none of them", async () => {
    const res = await putPrices({
      academicYear: NEXT_YEAR,
      prices: [
        { roomType: "Single-AC", amount: 5000 },
        { roomType: "Double-AC", amount: -1 },
      ],
    });
    assert.equal(res.status, 400);
    assert.equal(await prisma.roomPrice.count({ where: { academicYear: NEXT_YEAR } }), 0);
  });

  test("bad prices are refused with a message", async () => {
    const bad = [0, -5, 1000000.01, "12.345", "abc", "", null, true, [5]];
    for (const amount of bad) {
      const res = await putPrices({
        academicYear: YEAR,
        prices: [{ roomType: "Double-AC", amount }],
      });
      assert.equal(res.status, 400, JSON.stringify(amount));
      assert.match(res.body.error, /price for Double-AC/);
    }

    const price = { roomType: "Double-AC", amount: 10 };
    const badBodies = [
      {},
      { academicYear: YEAR },
      { academicYear: YEAR, prices: [] },
      { academicYear: YEAR, prices: [null] },
      { academicYear: YEAR, prices: [price, price] },
      { academicYear: YEAR, prices: [{ roomType: "Penthouse", amount: 10 }] },
      { academicYear: YEAR, prices: [{ roomType: "constructor", amount: 10 }] },
      { academicYear: "2081/82", prices: [price] },
      { academicYear: "2081/2083", prices: [price] },
    ];
    for (const body of badBodies) {
      const res = await putPrices(body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.ok(res.body.error);
    }
  });

  test("the highest allowed price is accepted", async () => {
    const res = await putPrices({
      academicYear: YEAR,
      prices: [{ roomType: "Double-Non-Ac", amount: 1000000 }],
    });
    assert.equal(res.status, 200);
  });

  test("making a second year current leaves exactly one", async () => {
    assert.equal((await putSetting(setting({ makeCurrent: true }))).status, 200);
    const second = setting({ academicYear: NEXT_YEAR, firstDueDate: "2082-09-05", makeCurrent: true });
    assert.equal((await putSetting(second)).status, 200);

    const current = await prisma.feeSetting.findMany({ where: { isCurrent: true } });
    assert.deepEqual(current.map((s) => s.academicYear), [NEXT_YEAR]);

    const read = await api.request("GET", "/fees/settings/current", { as: STUDENT });
    assert.deepEqual(read.body, {
      academicYear: NEXT_YEAR,
      instalmentCount: 3,
      firstDueDate: "2082-09-05",
      daysBetweenInstalments: 45,
    });
  });

  test("two years made current at the same moment still leave one", async () => {
    for (let round = 0; round < 10; round += 1) {
      await prisma.feeSetting.deleteMany({ where: { academicYear: { in: [YEAR, NEXT_YEAR] } } });
      const results = await Promise.all([
        putSetting(setting({ makeCurrent: true })),
        putSetting(setting({ academicYear: NEXT_YEAR, makeCurrent: true })),
      ]);
      assert.deepEqual(results.map((r) => r.status), [200, 200]);
      assert.equal(await prisma.feeSetting.count({ where: { isCurrent: true } }), 1);
    }
  });

  test("editing the current year without makeCurrent keeps it current", async () => {
    await putSetting(setting({ makeCurrent: true }));
    const { daysBetweenInstalments, ...withoutDays } = setting({ instalmentCount: 4 });
    const res = await putSetting(withoutDays);
    assert.deepEqual(res.body.setting, {
      ...withoutDays,
      daysBetweenInstalments,
      isCurrent: true,
    });
  });

  test("bad settings are refused with a message", async () => {
    const bad = [
      { instalmentCount: 0 },
      { instalmentCount: 5 },
      { instalmentCount: 2.5 },
      { instalmentCount: "3" },
      { firstDueDate: "2081-02-31" },
      { firstDueDate: "05/09/2081" },
      { firstDueDate: undefined },
      { daysBetweenInstalments: 0 },
      { daysBetweenInstalments: 1.5 },
      { daysBetweenInstalments: null },
      { academicYear: "2081" },
      { makeCurrent: "yes" },
    ];
    for (const overrides of bad) {
      const res = await putSetting(setting(overrides));
      assert.equal(res.status, 400, JSON.stringify(overrides));
      assert.match(res.body.error, new RegExp(Object.keys(overrides)[0]));
    }
  });

  test("students can read but not change; signed-out callers can do neither", async () => {
    const reads = ["/fees/settings/current", "/fees/prices"];
    const adminRoutes = [
      ["GET", "/admin/fees/settings"],
      ["PUT", "/admin/fees/prices"],
      ["PUT", "/admin/fees/settings"],
    ];
    for (const path of reads) {
      assert.equal((await api.request("GET", path, { as: STUDENT })).status, 200, path);
      assert.equal((await api.request("GET", path)).status, 403, path);
    }
    for (const [method, path] of adminRoutes) {
      assert.equal((await api.request(method, path, { as: STUDENT })).status, 403, path);
      assert.equal((await api.request(method, path)).status, 403, path);
    }
    const all = await api.request("GET", "/admin/fees/settings", { as: ADMIN });
    assert.equal(all.status, 200);
    assert.ok(all.body.some((s) => s.academicYear === YEAR && s.isCurrent === true));
  });
});
