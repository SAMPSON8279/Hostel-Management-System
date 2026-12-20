/**
 * Field validation that used to be declared on the Sequelize models.
 *
 * Prisma has no model-level validators, so the two checks that user.model.js
 * carried are enforced here and called from the controllers before a write.
 */

// A student ID is 8 digits (University of Ghana, e.g. 22300655) or the older
// "NNMYYBBnnn" shape that the seed data uses, e.g. NNM22CS001.
const USER_ID_PATTERN = /^(?:\d{8}|NNM\d{2}[A-Z]{2}\d{3})$/;

// Deliberately loose: the same shape Sequelize's isEmail accepted in practice.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidUserId(value) {
  return typeof value === "string" && USER_ID_PATTERN.test(value);
}

function isValidEmail(value) {
  return typeof value === "string" && EMAIL_PATTERN.test(value);
}

module.exports = {
  USER_ID_PATTERN,
  EMAIL_PATTERN,
  isValidUserId,
  isValidEmail,
};