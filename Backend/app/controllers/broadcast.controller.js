const prisma = require("../prisma");

const MAX_RECIPIENTS = 5000;
const MAX_MESSAGE_LENGTH = 5000;
const BROADCAST_TITLE = "Hostel Broadcast";

function audienceWhere(audience, senderId) {
  const where = { id: { not: senderId } };
  const studentRole = { roles: { some: { role: { name: "user" } } } };

  switch (audience.type) {
    case "all":
      return { ...where, ...studentRole };
    case "block":
      return {
        ...where,
        ...studentRole,
        roomLinks: { some: { room: { block: audience.block } } },
      };
    case "room":
      return {
        ...where,
        ...studentRole,
        roomLinks: { some: { roomId: audience.roomId } },
      };
    case "role":
      return {
        ...where,
        AND: [studentRole, { roles: { some: { role: { name: audience.role } } } }],
      };
    default:
      return null;
  }
}

async function getAudienceWhere(audience, senderId) {
  if (!audience || typeof audience !== "object" || Array.isArray(audience)) {
    return { error: "A valid audience is required" };
  }

  if (audience.type === "all") {
    return { where: audienceWhere(audience, senderId) };
  }

  if (
    audience.type === "block" &&
    typeof audience.block === "string" &&
    audience.block.trim()
  ) {
    return {
      where: audienceWhere({ ...audience, block: audience.block.trim() }, senderId),
    };
  }

  if (
    audience.type === "room" &&
    Number.isInteger(Number(audience.roomId)) &&
    Number(audience.roomId) > 0
  ) {
    return {
      where: audienceWhere({ ...audience, roomId: Number(audience.roomId) }, senderId),
    };
  }

  if (
    audience.type === "role" &&
    typeof audience.role === "string" &&
    audience.role.trim()
  ) {
    const roleName = audience.role.trim();
    const role = await prisma.role.findFirst({ where: { name: roleName } });
    if (!role) return { error: "Choose a valid role" };
    return {
      where: audienceWhere({ ...audience, role: roleName }, senderId),
    };
  }

  return { error: "Choose a valid audience and target" };
}

exports.getOptions = async (_req, res) => {
  try {
    const [blocks, rooms, roles] = await Promise.all([
      prisma.room.findMany({
        distinct: ["block"],
        select: { block: true },
        orderBy: { block: "asc" },
      }),
      prisma.room.findMany({
        select: { id: true, block: true },
        orderBy: { id: "asc" },
      }),
      prisma.role.findMany({
        where: { name: { not: null } },
        select: { name: true },
        orderBy: { id: "asc" },
      }),
    ]);

    res.status(200).json({
      blocks: blocks.map(({ block }) => block),
      rooms,
      roles: roles.map(({ name }) => name).filter(Boolean),
    });
  } catch (error) {
    console.error("Error loading broadcast audience options:", error);
    res.status(500).json({ error: "Failed to load broadcast audience options" });
  }
};

exports.previewAudience = async (req, res) => {
  try {
    const result = await getAudienceWhere(req.body && req.body.audience, req.userId);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }

    const recipientCount = await prisma.user.count({ where: result.where });
    res.status(200).json({
      recipientCount,
      maxRecipients: MAX_RECIPIENTS,
      exceedsLimit: recipientCount > MAX_RECIPIENTS,
    });
  } catch (error) {
    console.error("Error previewing broadcast audience:", error);
    res.status(500).json({ error: "Failed to preview broadcast audience" });
  }
};

exports.sendBroadcast = async (req, res) => {
  try {
    const message =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      return res.status(400).json({ error: "Broadcast message is required" });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: `Broadcast message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
      });
    }

    const result = await getAudienceWhere(req.body.audience, req.userId);
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }

    const audienceSize = await prisma.user.count({ where: result.where });
    if (audienceSize === 0) {
      return res.status(400).json({ error: "The selected audience is empty" });
    }
    if (audienceSize > MAX_RECIPIENTS) {
      return res.status(413).json({
        error: `A broadcast cannot be sent to more than ${MAX_RECIPIENTS} recipients`,
        recipientCount: audienceSize,
        maxRecipients: MAX_RECIPIENTS,
      });
    }

    const recipients = await prisma.user.findMany({
      where: result.where,
      select: { id: true },
      take: MAX_RECIPIENTS + 1,
    });
    if (recipients.length === 0) {
      return res.status(400).json({ error: "The selected audience is empty" });
    }
    if (recipients.length > MAX_RECIPIENTS) {
      return res.status(413).json({
        error: `A broadcast cannot be sent to more than ${MAX_RECIPIENTS} recipients`,
        recipientCount: recipients.length,
        maxRecipients: MAX_RECIPIENTS,
      });
    }

    const { count } = await prisma.notification.createMany({
      data: recipients.map(({ id }) => ({
        title: BROADCAST_TITLE,
        message,
        senderId: req.userId,
        recipientId: id,
      })),
    });

    res.status(201).json({
      message: "Broadcast sent successfully",
      recipientCount: count,
    });
  } catch (error) {
    console.error("Error sending broadcast:", error);
    res.status(500).json({ error: "Failed to send broadcast" });
  }
};

exports.audienceWhere = audienceWhere;
exports.MAX_RECIPIENTS = MAX_RECIPIENTS;
