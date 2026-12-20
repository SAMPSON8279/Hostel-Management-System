const prisma = require("../prisma");

/**
 * GET /admin/stats
 *
 * The six KPI tiles across the top of the Admin Management screen, in one
 * round trip. Bed counts come from the `beds` table rather than from summing
 * room capacities, so a Reserved bed is reported as neither free nor taken --
 * which is what it is.
 */
exports.getStats = async (req, res) => {
  try {
    const [
      totalStudents,
      totalRooms,
      availableBeds,
      occupiedBeds,
      reservedBeds,
      pendingBookings,
      openMaintenance,
    ] = await Promise.all([
      // "Students" means holders of the plain `user` role, not every account.
      prisma.user.count({ where: { roles: { some: { role: { name: "user" } } } } }),
      prisma.room.count(),
      prisma.bed.count({ where: { status: "Available" } }),
      prisma.bed.count({ where: { status: "Occupied" } }),
      prisma.bed.count({ where: { status: "Reserved" } }),
      prisma.booking.count({ where: { status: "Pending" } }),
      prisma.maintenanceRequest.count({
        where: { status: { in: ["Open", "In_Progress"] } },
      }),
    ]);

    res.status(200).json({
      totalStudents,
      totalRooms,
      availableBeds,
      occupiedBeds,
      reservedBeds,
      pendingBookings,
      openMaintenance,
    });
  } catch (error) {
    console.error("Error building admin stats:", error);
    res.status(500).json({ error: "Failed to build admin stats" });
  }
};

/**
 * GET /admin/roles
 *
 * Role names with how many accounts hold each, for the "User roles and
 * permissions" table. The human-facing label and the "Can access" copy are
 * presentation and live in the frontend.
 */
exports.getRoleSummary = async (req, res) => {
  try {
    const roles = await prisma.role.findMany({
      orderBy: { id: "asc" },
      include: { _count: { select: { users: true } } },
    });

    res.status(200).json(
      roles.map((role) => ({
        id: role.id,
        name: role.name,
        accounts: role._count.users,
      }))
    );
  } catch (error) {
    console.error("Error building role summary:", error);
    res.status(500).json({ error: "Failed to build role summary" });
  }
};


/* ------------------------------------------------------------------------ *
 * Role management (Admin Management > Manage)
 * ------------------------------------------------------------------------ */

// Every account is a "user" (student) from sign-up, so that role is never
// handed out or taken away here -- only the staff roles are.
const STAFF_ROLES = ["admin", "mess-admin", "clean-admin"];
const ACCOUNT_SELECT = { id: true, username: true, email: true };

function roleListMessage() {
  return `role must be one of: ${STAFF_ROLES.join(", ")}`;
}

/** GET /admin/roles/:name/users - the accounts that hold one staff role. */
exports.getRoleUsers = async (req, res) => {
  try {
    const name = String(req.params.name || "");
    if (!STAFF_ROLES.includes(name)) {
      return res.status(400).json({ error: roleListMessage() });
    }

    const role = await prisma.role.findFirst({ where: { name } });
    if (!role) {
      return res.status(404).json({ error: "Role not found" });
    }

    const links = await prisma.userRole.findMany({
      where: { roleId: role.id },
      include: { user: { select: ACCOUNT_SELECT } },
      orderBy: { userId: "asc" },
    });

    res.status(200).json(links.map((link) => link.user));
  } catch (error) {
    console.error("Error listing role accounts:", error);
    res.status(500).json({ error: "Failed to load the accounts for this role" });
  }
};

/** POST /admin/roles/assign  { userId, role } - safe to repeat. */
exports.assignRole = async (req, res) => {
  try {
    const { userId, role: roleName } = req.body || {};

    if (!STAFF_ROLES.includes(roleName)) {
      return res.status(400).json({ error: roleListMessage() });
    }
    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    const [role, user] = await Promise.all([
      prisma.role.findFirst({ where: { name: roleName } }),
      prisma.user.findUnique({
        where: { id: String(userId) },
        select: ACCOUNT_SELECT,
      }),
    ]);
    if (!role) {
      return res.status(404).json({ error: "Role not found" });
    }
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });

    res.status(200).json({
      message: `${user.username || user.id} now holds the ${roleName} role`,
      user,
    });
  } catch (error) {
    console.error("Error assigning role:", error);
    res.status(500).json({ error: "Failed to assign the role" });
  }
};

/**
 * POST /admin/roles/remove  { userId, role }
 *
 * The hostel must never be left without an administrator, so the last holder
 * of the admin role cannot be removed.
 */
exports.removeRole = async (req, res) => {
  try {
    const { userId, role: roleName } = req.body || {};

    if (!STAFF_ROLES.includes(roleName)) {
      return res.status(400).json({ error: roleListMessage() });
    }
    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    const role = await prisma.role.findFirst({ where: { name: roleName } });
    if (!role) {
      return res.status(404).json({ error: "Role not found" });
    }

    const key = { userId: String(userId), roleId: role.id };
    const outcome = await prisma.$transaction(async (tx) => {
      const link = await tx.userRole.findUnique({
        where: { userId_roleId: key },
      });
      if (!link) return "missing";

      if (roleName === "admin") {
        const holders = await tx.userRole.count({
          where: { roleId: role.id },
        });
        if (holders <= 1) return "last-admin";
      }

      await tx.userRole.delete({ where: { userId_roleId: key } });
      return "removed";
    });

    if (outcome === "missing") {
      return res
        .status(404)
        .json({ error: "That account does not hold this role" });
    }
    if (outcome === "last-admin") {
      return res.status(409).json({
        error: "There must always be at least one hostel administrator",
      });
    }

    res.status(200).json({ message: "Role removed" });
  } catch (error) {
    console.error("Error removing role:", error);
    res.status(500).json({ error: "Failed to remove the role" });
  }
};
