const { afterEach, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../app/prisma");
const notification = require("../app/controllers/notification.controller");
const registerNotificationRoutes = require("../app/routes/notification.routes");
const { authJwt } = require("../app/middleware");

const originalMethods = {
  notificationFindMany: prisma.notification.findMany,
  notificationUpdateMany: prisma.notification.updateMany,
  notificationDeleteMany: prisma.notification.deleteMany,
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
  };
}

beforeEach(() => {
  prisma.notification.findMany = async () => [];
  prisma.notification.updateMany = async () => ({ count: 1 });
  prisma.notification.deleteMany = async () => ({ count: 1 });
});

afterEach(() => {
  prisma.notification.findMany = originalMethods.notificationFindMany;
  prisma.notification.updateMany = originalMethods.notificationUpdateMany;
  prisma.notification.deleteMany = originalMethods.notificationDeleteMany;
});

test("notification listing uses the signed-in user and rejects another user's id", async () => {
  let where;
  prisma.notification.findMany = async (args) => {
    where = args.where;
    return [];
  };
  const ownInbox = response();
  await notification.getNotifications({ userId: "student-1", params: {} }, ownInbox);
  assert.equal(ownInbox.statusCode, 200);
  assert.deepEqual(where, { recipientId: "student-1" });

  const otherInbox = response();
  await notification.getNotifications(
    { userId: "student-1", params: { recipientId: "student-2" } },
    otherInbox
  );
  assert.equal(otherInbox.statusCode, 403);
});

test("read, delete, and mark-all actions are scoped to the authenticated recipient", async () => {
  const filters = [];
  prisma.notification.updateMany = async ({ where }) => {
    filters.push(where);
    return { count: 1 };
  };
  prisma.notification.deleteMany = async ({ where }) => {
    filters.push(where);
    return { count: 1 };
  };

  const readResponse = response();
  await notification.markRead(
    { userId: "student-1", params: {}, body: { id: 8 } },
    readResponse
  );
  const deleteResponse = response();
  await notification.deleteNotification(
    { userId: "student-1", params: {}, body: { id: 8 } },
    deleteResponse
  );
  const allReadResponse = response();
  await notification.markAllRead(
    { userId: "student-1", body: { recipientId: "student-2" } },
    allReadResponse
  );

  assert.deepEqual(filters, [
    { id: 8, recipientId: "student-1" },
    { id: 8, recipientId: "student-1" },
    { recipientId: "student-1", isRead: false },
  ]);
  assert.equal(readResponse.statusCode, 200);
  assert.equal(deleteResponse.statusCode, 200);
  assert.equal(allReadResponse.statusCode, 200);
});

test("notification writes use POST and inbox routes require authentication", () => {
  const registered = {};
  const app = {
    get: (path, ...handlers) => (registered[`GET ${path}`] = handlers),
    post: (path, ...handlers) => (registered[`POST ${path}`] = handlers),
  };
  registerNotificationRoutes(app);

  assert.equal(registered["GET /notification/markRead/8"], undefined);
  assert.deepEqual(registered["GET /notification/get"][0], [authJwt.verifyToken]);
  assert.deepEqual(registered["POST /notification/markRead"][0], [
    authJwt.verifyToken,
  ]);
});
