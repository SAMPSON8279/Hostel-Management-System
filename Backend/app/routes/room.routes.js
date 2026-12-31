const { authJwt } = require("../middleware");
const controller = require("../controllers/room.controller");

module.exports = function (app) {
  // Public room information
  app.get("/room", controller.getAllRooms);
  app.post("/room/roombyid", controller.getRoomByID);

  // Admin-only room management
  app.post(
    "/admin/room/createroom",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.createRoom
  );

  app.post(
    "/admin/room/addroommate",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.addRoomMate
  );

  app.post(
    "/admin/room/deleteroom",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.deleteRoom
  );

  app.post(
    "/admin/room/updateroom",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.updateRoom
  );

  app.post(
    "/admin/room/deleteroommate",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.removeRoomMate
  );
};