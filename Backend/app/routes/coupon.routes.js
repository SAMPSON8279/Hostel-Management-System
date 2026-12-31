const { authJwt } = require("../middleware");
const controller = require("../controllers/coupon.controller");

module.exports = function (app) {
  const messAdminOnly = [authJwt.verifyToken, authJwt.isMessAdmin];

  // Student coupon retrieval
  app.get("/coupon/get/:userId", controller.getUserCoupon);

  // Mess-admin coupon management
  app.post("/coupon/create", messAdminOnly, controller.createCoupon);
  app.post("/coupon/release", messAdminOnly, controller.releaseCoupon);
  app.get(
    "/coupon/mess-admin/allCoupons",
    messAdminOnly,
    controller.getAllCoupons
  );
  app.post(
    "/coupon/mess-admin/deleteCoupon",
    messAdminOnly,
    controller.deleteCoupons
  );

  // Mess-admin coupon validation
  app.post("/mess/coupon/check", messAdminOnly, controller.checkCoupon);
};
