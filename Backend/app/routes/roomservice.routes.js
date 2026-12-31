const { authJwt } = require("../middleware");
const controller = require("../controllers/roomservice.controller");

module.exports = function (app) {
  const cleanAdminOnly = [authJwt.verifyToken, authJwt.isCleanAdmin];

  // Cleaning-admin operations
  app.get(
    "/clean-admin/roomservice",
    cleanAdminOnly,
    controller.getAllRoomServices
  );

  app.post(
    "/createroomservice",
    cleanAdminOnly,
    controller.createRoomService
  );

  app.get(
    "/deleteroomservice/:id",
    cleanAdminOnly,
    controller.deleteRoomService
  );

  app.post(
    "/admin/updateroomservice",
    cleanAdminOnly,
    controller.updateRoomService
  );
};
