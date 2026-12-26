const controller = require("../controllers/notification.controller");

module.exports = function (app) {
  app.post("/notification/send", controller.sendNotification);
  app.get("/notification/get/:recipientId", controller.getNotifications);
  // Writes use POST only; GET endpoints should not mutate state.
  app.post("/notification/markRead", controller.markRead);
  app.post("/notification/delete", controller.deleteNotification);
  app.post("/notification/markAllRead", controller.markAllRead);
  app.post("/notification/update", controller.updateNotification);
  app.get("/admin/notification/get", controller.showAllNotifications);
};
