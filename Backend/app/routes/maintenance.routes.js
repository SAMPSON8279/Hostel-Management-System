const { authJwt } = require("../middleware");
const controller = require("../controllers/maintenance.controller");

module.exports = function (app) {
  // Student: Maintenance Requests
  app.post("/maintenance", controller.createRequest);

  app.get("/maintenance/user/:userId", controller.getRequestsForUser);
  // Hostel office: Admin-only maintenance management
  app.get(
    "/admin/maintenance",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.getAllRequests
  );

  app.post(
    "/admin/maintenance/status",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.updateStatus
  );
};