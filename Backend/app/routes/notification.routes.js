const controller = require("../controllers/notification.controller");
const { authJwt } = require("../middleware");

module.exports = function (app) {
  const authenticated = [authJwt.verifyToken];
  const adminOnly = [authJwt.verifyToken, authJwt.isAdmin];

  app.post("/notification/send", adminOnly, controller.sendNotification);
  app.get("/notification/get", authenticated, controller.getNotifications);
  app.get("/notification/get/:recipientId", authenticated, controller.getNotifications);
  app.post("/notification/markRead", authenticated, controller.markRead);
  app.post("/notification/delete", authenticated, controller.deleteNotification);
  app.post("/notification/markAllRead", authenticated, controller.markAllRead);
  app.post("/notification/update", authenticated, controller.updateNotification);
  app.get("/admin/notification/get", adminOnly, controller.showAllNotifications);
};
