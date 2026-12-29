const bcrypt = require("bcryptjs");
const prisma = require("../app/prisma");
const { isValidUserId } = require("../app/Helper/validate");
const { roleList } = require("./roles");
const { generatePricing } = require("./pricing");

/**
 * The data a real installation needs: roles, room prices, fee settings and
 * one administrator. Safe to run more than once.
 */

async function generateRoles() {
  for (const role of roleList) {
    await prisma.role.upsert({
      where: { id: role.id },
      create: { id: role.id, name: role.name },
      update: {},
    });
  }
  console.log("Roles initialized");
}

async function generateFirstAdmin() {
  // Once any admin exists, nothing is created and no password is changed.
  const admin = await prisma.user.findFirst({
    where: { roles: { some: { role: { name: "admin" } } } },
    select: { id: true },
  });
  if (admin) {
    console.log("An administrator already exists");
    return;
  }

  const username = (process.env.ADMIN_USERNAME || "").trim();
  const password = process.env.ADMIN_PASSWORD || "";
  const id = process.env.ADMIN_ID || "00000000";

  if (!username || password.length < 8) {
    throw new Error(
      "Set ADMIN_USERNAME and ADMIN_PASSWORD (at least 8 characters)"
    );
  }
  if (!isValidUserId(id)) {
    throw new Error("ADMIN_ID must be 8 digits, for example 22300655");
  }
  // Sign-in looks users up by username, so it must not be shared.
  const taken = await prisma.user.findFirst({
    where: { OR: [{ id }, { username }] },
    select: { id: true },
  });
  if (taken) {
    throw new Error("That ADMIN_ID or ADMIN_USERNAME belongs to another user");
  }

  const role = await prisma.role.findFirst({ where: { name: "admin" } });
  await prisma.user.create({
    data: {
      id,
      username,
      password: bcrypt.hashSync(password, 8),
      roles: { create: { roleId: role.id } },
    },
  });
  console.log(`First administrator created: ${username}`);
}

async function seedBase() {
  await generateRoles();
  await generatePricing();
  await generateFirstAdmin();
}

module.exports = { generateRoles, seedBase };
