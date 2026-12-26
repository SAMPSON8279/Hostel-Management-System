const prisma = require("../prisma");

const STAFF_ROLES = ["admin", "mess-admin", "clean-admin"];
const MAX_RECIPIENTS = 5000;

function audienceWhere(audience, senderId) {
  if (!senderId || typeof senderId !== "string") {
    return { error: "Authenticated sender is required" };
  }
  if (!audience || typeof audience !== "object" || Array.isArray(audience)) {
    return { error: "audience must be an object with a supported type" };
  }

  const excludeSender = { id: { not: senderId } };
  switch (audience.type) {
    case "all":
      return {
        where: {
          ...excludeSender,
          roles: { some: { role: { name: "user" } } },
        },
      };
    case "block":
      if (typeof audience.value !== "string" || !audience.value.trim()) {
        return { error: "A non-empty block value is required" };
      }
      return {
        where: {
          ...excludeSender,
          roles: { some: { role: { name: "user" } } },
          roomLinks: {
            some: { room: { block: audience.value.trim().toUpperCase() } },
          },
        },
      };
    case "room":
      if (
        typeof audience.value !== "number" ||
        !Number.isInteger(audience.value) ||
        audience.value <= 0
      ) {
        return { error: "A positive integer room value is required" };
      }
      return {
        where: {
          ...excludeSender,
          roles: { some: { role: { name: "user" } } },
          roomLinks: { some: { roomId: audience.value } },
        },
      };
    case "role":
      if (!STAFF_ROLES.includes(audience.value)) {
        return {
          error: `A supported staff role is required: ${STAFF_ROLES.join(", ")}`,
        };
      }
      return {
        where: {
          ...excludeSender,
          roles: { some: { role: { name: audience.value } } },
        },
      };
    default:
      return {
        error: "Unknown audience type. Use all, block, room, or role.",
      };
  }
}

function sendError(res, error) {
  if (error.code === "P2003") {
    return res.status(404).json({ error: "A recipient is no longer available" });
  }
  console.error("Error processing notification broadcast:", error);
  return res.status(500).json({ error: "Failed to process notification broadcast" });
}

exports.previewBroadcast = async (req, res) => {
  const selection = audienceWhere(req.body?.audience, req.userId);
  if (selection.error) {
    return res.status(400).json({ error: selection.error });
  }

  try {
    const [count, recipients] = await Promise.all([
      prisma.user.count({ where: selection.where }),
      prisma.user.findMany({
        where: selection.where,
        select: { id: true, username: true },
        orderBy: { id: "asc" },
        take: 5,
      }),
    ]);

    if (count === 0) {
      return res.status(400).json({ error: "This audience has no recipients" });
    }
    if (count > MAX_RECIPIENTS) {
      return res.status(400).json({
        error: `This audience exceeds the ${MAX_RECIPIENTS}-recipient limit`,
      });
    }

    return res.status(200).json({
      count,
      sample: recipients.map((recipient) => recipient.username || recipient.id),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

exports.sendBroadcast = async (req, res) => {
  const { title, message, audience } = req.body || {};
  if (typeof title !== "string" || !title.trim() || title.length > 100) {
    return res.status(400).json({ error: "Title must be 1–100 characters" });
  }
  if (
    typeof message !== "string" ||
    !message.trim() ||
    message.length > 1000
  ) {
    return res.status(400).json({ error: "Message must be 1–1000 characters" });
  }

  const selection = audienceWhere(audience, req.userId);
  if (selection.error) {
    return res.status(400).json({ error: selection.error });
  }

  try {
    const recipients = await prisma.user.findMany({
      where: selection.where,
      select: { id: true },
      orderBy: { id: "asc" },
      take: MAX_RECIPIENTS + 1,
    });

    if (recipients.length === 0) {
      return res.status(400).json({ error: "This audience has no recipients" });
    }
    if (recipients.length > MAX_RECIPIENTS) {
      return res.status(400).json({
        error: `This audience exceeds the ${MAX_RECIPIENTS}-recipient limit`,
      });
    }

    const result = await prisma.$transaction((transaction) =>
      transaction.notification.createMany({
        data: recipients.map(({ id }) => ({
          title: title.trim(),
          message,
          senderId: req.userId,
          recipientId: id,
        })),
      })
    );

    return res.status(201).json({ sent: result.count });
  } catch (error) {
    return sendError(res, error);
  }
};
