const { authJwt } = require("../middleware");
const controller = require("../controllers/broadcast.controller");

module.exports = function (app) {
  const adminOnly = [authJwt.verifyToken, authJwt.isAdmin];

  app.get("/admin/broadcast/options", adminOnly, controller.getOptions);
  app.post("/admin/broadcast/preview", adminOnly, controller.previewAudience);
  app.post("/admin/broadcast/send", adminOnly, controller.sendBroadcast);
};
