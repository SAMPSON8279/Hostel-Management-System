const { authJwt } = require("../middleware");
const controller = require("../controllers/booking.controller");

module.exports = function (app) {
  // Student: Bed Booking screen
  app.get("/room/beds/:roomId", controller.getBedsForRoom);
  app.post("/room/book", controller.createBooking);
  app.get("/booking/user/:userId", controller.getBookingsForUser);
  app.post("/booking/cancel", controller.cancelBooking);

  // Hostel office: Admin-only booking management
  app.get(
    "/admin/booking/requests",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.getAllBookings
  );

  app.post(
    "/admin/booking/approve",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.approveBooking
  );

  app.post(
    "/admin/booking/reject",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.rejectBooking
  );

  app.post(
    "/admin/booking/release",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.releaseBed
  );
};
