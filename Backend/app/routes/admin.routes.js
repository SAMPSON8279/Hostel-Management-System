const { authJwt } = require("../middleware");
const controller = require("../controllers/admin.controller");

module.exports = function (app) {
  // Admin-only access
  const adminOnly = [authJwt.verifyToken, authJwt.isAdmin];

  // Admin Management screen
  app.get("/admin/stats", adminOnly, controller.getStats);
  app.get("/admin/roles", adminOnly, controller.getRoleSummary);

  // Role management
  app.get("/admin/roles/:name/users", adminOnly, controller.getRoleUsers);
  app.post("/admin/roles/assign", adminOnly, controller.assignRole);
  app.post("/admin/roles/remove", adminOnly, controller.removeRole);
};