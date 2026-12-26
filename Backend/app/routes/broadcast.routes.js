const { authJwt } = require("../middleware");
const controller = require("../controllers/broadcast.controller");

module.exports = function (app) {
  const adminOnly = [authJwt.verifyToken, authJwt.isAdmin];

  app.post(
    "/admin/notification/broadcast/preview",
    adminOnly,
    controller.previewBroadcast
  );
  app.post(
    "/admin/notification/broadcast",
    adminOnly,
    controller.sendBroadcast
  );
};
