const { skip, startApi } = require("./helpers");
const { after, before, beforeEach, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { Prisma } = require("@prisma/client");
const prisma = require("../app/prisma");
const { buildInstalments } = require("../app/Helper/feeAccounts");

const day = (date) => date.toISOString().slice(0, 10);

const plan = (totalFee, instalmentCount) =>
  buildInstalments({
    totalFee,
    instalmentCount,
    firstDueDate: new Date("2026-09-05T00:00:00Z"),
    daysBetweenInstalments: 30,
  });

const amounts = (instalments) => instalments.map((i) => i.amount.toFixed(2));

describe("splitting a fee", () => {
  test("instalments always add up to the fee exactly", () => {
    for (const total of ["1000.00", "4799.99", "0.10", "1000000.00"]) {
      for (const count of [1, 2, 3, 4]) {
        const parts = plan(total, count);
        const sum = parts.reduce((a, i) => a.plus(i.amount), new Prisma.Decimal(0));
        assert.equal(parts.length, count);
        assert.equal(sum.toFixed(2), total, `${total} in ${count}`);
      }
    }
  });

  test("the leftover pesewas go on the last instalment", () => {
    assert.deepEqual(amounts(plan("1000.00", 3)), ["333.33", "333.33", "333.34"]);
    assert.deepEqual(amounts(plan("4799.99", 4)), ["1199.99", "1199.99", "1199.99", "1200.02"]);
    assert.deepEqual(amounts(plan("0.10", 4)), ["0.02", "0.02", "0.02", "0.04"]);
  });

  test("due dates step on from the first one", () => {
    const parts = plan("4800", 4);
    assert.deepEqual(parts.map((i) => i.sequence), [1, 2, 3, 4]);
    assert.deepEqual(
      parts.map((i) => day(i.dueDate)),
      ["2026-09-05", "2026-10-05", "2026-11-04", "2026-12-04"]
    );
  });
});

describe("booking decisions and the fee account", { skip }, () => {
  const YEAR = "2091/2092";
  const STUDENT = "FEE-ACCOUNT-STUDENT";
  const ROOM = 990001;
  let api;

  async function cleanUp() {
    await prisma.user.deleteMany({ where: { id: STUDENT } });
    await prisma.room.deleteMany({ where: { id: ROOM } });
    await prisma.roomPrice.deleteMany({ where: { academicYear: YEAR } });
    await prisma.feeSetting.deleteMany({ where: { academicYear: YEAR } });
  }

  before(async () => {
    api = await startApi(require("../app/routes/booking.routes"));
  });

  beforeEach(async () => {
    await cleanUp();
    await prisma.user.create({ data: { id: STUDENT } });
    await prisma.room.create({
      data: {
        id: ROOM,
        block: "Z",
        type: "Double_AC",
        capacity: 2,
        beds: { create: [{ bedNumber: 1 }, { bedNumber: 2 }] },
      },
    });
    await prisma.roomPrice.create({
      data: { academicYear: YEAR, roomType: "Double_AC", amount: "1000.00" },
    });
    await prisma.feeSetting.create({
      data: {
        academicYear: YEAR,
        instalmentCount: 3,
        firstDueDate: new Date("2091-09-05T00:00:00Z"),
        daysBetweenInstalments: 30,
      },
    });
  });

  after(async () => {
    await cleanUp();
    await api.close();
    await prisma.$disconnect();
  });

  const post = (path, body) => api.request("POST", path, { body });

  async function book(academicYear = YEAR) {
    const res = await post("/room/book", {
      userId: STUDENT,
      roomId: ROOM,
      bedNumber: 1,
      academicYear,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.booking.reference;
  }
  const approve = (reference) => post("/admin/booking/approve", { reference });
  const release = (reference) => post("/admin/booking/release", { reference });
  const accounts = () =>
    prisma.feeAccount.findMany({
      where: { userId: STUDENT },
      include: { instalments: { orderBy: { sequence: "asc" } } },
    });

  async function assertNothingChanged(reference) {
    const booking = await prisma.booking.findUnique({
      where: { reference },
      include: { bed: true },
    });
    assert.equal(booking.status, "Pending");
    assert.equal(booking.decidedAt, null);
    assert.equal(booking.bed.status, "Reserved");
    assert.equal(booking.bed.occupantId, null);
    assert.equal(await prisma.roomUser.count({ where: { userId: STUDENT } }), 0);
    assert.equal((await accounts()).length, 0);
  }

  test("approval creates one account that adds up to the price", async () => {
    const res = await approve(await book());
    assert.equal(res.status, 200);
    assert.equal(res.body.booking.status, "Approved");

    const [account, ...others] = await accounts();
    assert.equal(others.length, 0);
    assert.equal(account.academicYear, YEAR);
    assert.equal(account.totalFee.toFixed(2), "1000.00");
    assert.deepEqual(amounts(account.instalments), ["333.33", "333.33", "333.34"]);
    assert.deepEqual(
      account.instalments.map((i) => day(i.dueDate)),
      ["2091-09-05", "2091-10-05", "2091-11-04"]
    );
  });

  test("a booking made with the short year is billed for the same year", async () => {
    const reference = await book("2091/92");
    assert.equal((await approve(reference)).status, 200);
    assert.equal((await accounts())[0].academicYear, YEAR);
  });

  test("a year that is not a year cannot be booked", async () => {
    const res = await post("/room/book", {
      userId: STUDENT,
      roomId: ROOM,
      bedNumber: 1,
      academicYear: "next year",
    });
    assert.equal(res.status, 400);
  });

  test("a missing price blocks the approval and changes nothing", async () => {
    await prisma.roomPrice.deleteMany({ where: { academicYear: YEAR } });
    const reference = await book();
    const res = await approve(reference);
    assert.equal(res.status, 409);
    assert.equal(
      res.body.error,
      `No price is set for Double-AC in ${YEAR}. Set it under Fees & Pricing first.`
    );
    await assertNothingChanged(reference);
  });

  test("a missing instalment plan blocks the approval too", async () => {
    await prisma.feeSetting.deleteMany({ where: { academicYear: YEAR } });
    const reference = await book();
    const res = await approve(reference);
    assert.equal(res.status, 409);
    assert.match(res.body.error, /No instalment plan is set/);
    await assertNothingChanged(reference);
  });

  test("a second approval is rejected", async () => {
    const reference = await book();
    assert.equal((await approve(reference)).status, 200);
    assert.equal((await approve(reference)).status, 409);
    assert.equal((await accounts()).length, 1);
  });

  test("approvals sent at the same moment create one account", async () => {
    const reference = await book();
    const results = await Promise.all([1, 2, 3, 4].map(() => approve(reference)));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409]);
    assert.equal((await accounts()).length, 1);
  });

  test("an account the student already has is left alone", async () => {
    await prisma.feeAccount.create({
      data: { userId: STUDENT, academicYear: YEAR, totalFee: "50.00" },
    });
    assert.equal((await approve(await book())).status, 200);
    const [account, ...others] = await accounts();
    assert.equal(others.length, 0);
    assert.equal(account.totalFee.toFixed(2), "50.00");
    assert.equal(account.instalments.length, 0);
  });

  test("releasing an unpaid booking removes the account", async () => {
    const reference = await book();
    await approve(reference);
    const res = await release(reference);
    assert.equal(res.status, 200);
    assert.equal(res.body.feeAccountKept, false);
    assert.equal((await accounts()).length, 0);
  });

  test("releasing a paid booking keeps the account and says so", async () => {
    const reference = await book();
    await approve(reference);
    const [account] = await accounts();
    await prisma.feeInstalment.update({
      where: { id: account.instalments[0].id },
      data: { paidOn: new Date("2091-09-01T00:00:00Z") },
    });
    const res = await release(reference);
    assert.equal(res.status, 200);
    assert.equal(res.body.feeAccountKept, true);
    assert.equal((await accounts()).length, 1);
  });

  test("cancelling a pending request reports that no account was kept", async () => {
    const res = await post("/booking/cancel", { reference: await book(), userId: STUDENT });
    assert.equal(res.status, 200);
    assert.equal(res.body.feeAccountKept, false);
  });
});
