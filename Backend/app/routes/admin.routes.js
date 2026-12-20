const { authJwt } = require("../middleware");
const controller = require("../controllers/admin.controller");

module.exports = function (app) {
  // Admin Management screen
  app.get("/admin/stats", controller.getStats);
  app.get("/admin/roles", controller.getRoleSummary);

  // Role management ("Manage" buttons). These change who can do what, so they
  // are admin-only from the start.
  const adminOnly = [authJwt.verifyToken, authJwt.isAdmin];
  app.get("/admin/roles/:name/users", adminOnly, controller.getRoleUsers);
  app.post("/admin/roles/assign", adminOnly, controller.assignRole);
  app.post("/admin/roles/remove", adminOnly, controller.removeRole);
};