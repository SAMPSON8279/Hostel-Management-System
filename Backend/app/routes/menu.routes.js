const { authJwt } = require("../middleware");
const controller = require("../controllers/menu.controller");

module.exports = function (app) {
  const messAdminOnly = [authJwt.verifyToken, authJwt.isMessAdmin];

  // Public menu lookup
  app.get("/menu", controller.getAllMenus);
  app.post("/menu-item", controller.getMenuByDayTime);

  // Mess-admin operations
  app.post("/mess-admin/createmenu", messAdminOnly, controller.createMenuItem);
  app.post("/mess-admin/deletemenu", messAdminOnly, controller.deleteMenuItem);
  app.post("/mess-admin/updatemenu", messAdminOnly, controller.updateMenuItem);
};
