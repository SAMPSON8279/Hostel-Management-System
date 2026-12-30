const { afterEach, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../app/prisma");
const { authJwt } = require("../app/middleware");
const broadcast = require("../app/controllers/broadcast.controller");
const registerBroadcastRoutes = require("../app/routes/broadcast.routes");

const originalMethods = {
  userCount: prisma.user.count,
  userFindMany: prisma.user.findMany,
  notificationCreateMany: prisma.notification.createMany,
  roleFindFirst: prisma.role.findFirst,
  userRoleFindMany: prisma.userRole.findMany,
};

function response() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
}

beforeEach(() => {
  prisma.user.count = async () => 2;
  prisma.user.findMany = async () => [{ id: "student-1" }, { id: "student-2" }];
  prisma.notification.createMany = async () => ({ count: 2 });
  prisma.role.findFirst = async ({ where }) => ({ id: 1, name: where.name });
  prisma.userRole.findMany = async () => [{ role: { name: "user" } }];
});

afterEach(() => {
  prisma.user.count = originalMethods.userCount;
  prisma.user.findMany = originalMethods.userFindMany;
  prisma.notification.createMany = originalMethods.notificationCreateMany;
  prisma.role.findFirst = originalMethods.roleFindFirst;
  prisma.userRole.findMany = originalMethods.userRoleFindMany;
});

test("sends a broadcast via createMany and excludes the sender", async () => {
  let where;
  let createManyArgs;
  prisma.user.count = async (args) => {
    where = args.where;
    return 2;
  };
  prisma.user.findMany = async (args) => {
    assert.deepEqual(args.where, where);
    return [{ id: "student-1" }, { id: "student-2" }];
  };
  prisma.notification.createMany = async (args) => {
    createManyArgs = args;
    return { count: args.data.length };
  };

  const res = response();
  await broadcast.sendBroadcast(
    {
      userId: "admin-1",
      body: { message: "Water shutoff at 5 PM", audience: { type: "all" } },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.recipientCount, 2);
  assert.equal(where.id.not, "admin-1");
  assert.deepEqual(createManyArgs.data.map((item) => item.recipientId), [
    "student-1",
    "student-2",
  ]);
  assert.ok(createManyArgs.data.every((item) => item.senderId === "admin-1"));
});

test("rejects empty or oversized messages without querying recipients", async () => {
  let countCalls = 0;
  prisma.user.count = async () => {
    countCalls += 1;
    return 1;
  };
  for (const message of ["  ", "x".repeat(5001)]) {
    const res = response();
    await broadcast.sendBroadcast(
      { userId: "admin-1", body: { message, audience: { type: "all" } } },
      res
    );
    assert.equal(res.statusCode, 400);
  }
  assert.equal(countCalls, 0);
});

test("rejects an empty audience without creating notifications", async () => {
  prisma.user.count = async () => 0;
  let createCalls = 0;
  prisma.notification.createMany = async () => {
    createCalls += 1;
    return { count: 0 };
  };
  const res = response();
  await broadcast.sendBroadcast(
    { userId: "admin-1", body: { message: "Notice", audience: { type: "all" } } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.equal(createCalls, 0);
});

test("enforces the 5,000-recipient limit before loading recipient rows", async () => {
  prisma.user.count = async () => 5001;
  let findManyCalls = 0;
  prisma.user.findMany = async () => {
    findManyCalls += 1;
    return [];
  };
  const res = response();
  await broadcast.sendBroadcast(
    { userId: "admin-1", body: { message: "Notice", audience: { type: "all" } } },
    res
  );
  assert.equal(res.statusCode, 413);
  assert.equal(findManyCalls, 0);
});

test("builds audience filters for blocks, rooms, and roles", async () => {
  const filters = [];
  prisma.user.count = async ({ where }) => {
    filters.push(where);
    return 2;
  };
  let res = response();
  await broadcast.previewAudience(
    { userId: "admin-1", body: { audience: { type: "block", block: "North" } } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.recipientCount, 2);
  assert.equal(filters[0].roomLinks.some.room.block, "North");
  assert.deepEqual(filters[0].roles, { some: { role: { name: "user" } } });

  res = response();
  await broadcast.previewAudience(
    { userId: "admin-1", body: { audience: { type: "room", roomId: 104 } } },
    res
  );
  assert.deepEqual(res.statusCode, 200);
  assert.equal(filters[1].roomLinks.some.roomId, 104);

  let roleFilter;
  prisma.user.count = async ({ where }) => {
    roleFilter = where.AND;
    return 1;
  };
  res = response();
  await broadcast.previewAudience(
    { userId: "admin-1", body: { audience: { type: "role", role: "mess-admin" } } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(roleFilter, [
    { roles: { some: { role: { name: "user" } } } },
    { roles: { some: { role: { name: "mess-admin" } } } },
  ]);
});

test("reports notification creation failures without claiming success", async () => {
  prisma.notification.createMany = async () => {
    throw new Error("database write failed");
  };
  const res = response();
  await broadcast.sendBroadcast(
    { userId: "admin-1", body: { message: "Notice", audience: { type: "all" } } },
    res
  );
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { error: "Failed to send broadcast" });
});

test("rejects invalid targets and reports database errors", async () => {
  const invalid = response();
  await broadcast.previewAudience(
    { userId: "admin-1", body: { audience: { type: "room", roomId: -1 } } },
    invalid
  );
  assert.equal(invalid.statusCode, 400);

  prisma.user.count = async () => {
    throw new Error("database unavailable");
  };
  const failed = response();
  await broadcast.previewAudience(
    { userId: "admin-1", body: { audience: { type: "all" } } },
    failed
  );
  assert.equal(failed.statusCode, 500);
});

test("broadcast routes require a token and the admin role", async () => {
  const registered = {};
  const app = {
    get: (path, ...handlers) => (registered[`GET ${path}`] = handlers),
    post: (path, ...handlers) => (registered[`POST ${path}`] = handlers),
  };
  registerBroadcastRoutes(app);

  const sendHandlers = registered["POST /admin/broadcast/send"];
  assert.deepEqual(sendHandlers[0], [authJwt.verifyToken, authJwt.isAdmin]);

  const missingToken = response();
  sendHandlers[0][0]({ headers: {} }, missingToken, () => {
    assert.fail("request without a token must not proceed");
  });
  assert.equal(missingToken.statusCode, 403);

  const notAdmin = response();
  await authJwt.isAdmin({ userId: "student-1" }, notAdmin, () => {
    assert.fail("a student must not proceed");
  });
  assert.equal(notAdmin.statusCode, 403);
});
