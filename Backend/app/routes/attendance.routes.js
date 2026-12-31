const { authJwt } = require("../middleware");
const controller = require("../controllers/attendance.controller");

module.exports = function (app) {
  // Student attendance and leave operations
  app.post(
    "/attendance/getStudentAttendance",
    controller.getAttendance
  );

  app.post(
    "/attendance/applyLeave",
    controller.applyLeave
  );

  // Admin-only attendance management
  app.get(
    "/admin/attendance/attendanceList",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.getAttendanceList
  );

  app.get(
    "/admin/attendance/leaveList",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.getLeaveList
  );

  app.post(
    "/admin/attendance/approve",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.approveLeave
  );

  app.post(
    "/admin/attendance",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.attendance
  );

  app.post(
    "/admin/attendance/present",
    [authJwt.verifyToken, authJwt.isAdmin],
    controller.markPresent
  );
};