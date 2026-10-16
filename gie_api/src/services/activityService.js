import { many, run } from "../db/client.js";

/** @param db client de la transaction appelante, le cas échéant */
export async function logActivity(
  {
    type,
    label,
    detail,
    actorId = null,
    actorName = "",
    ipAddress = "",
  } = {},
  db = { run },
) {
  await db.run(
    `INSERT INTO activity_logs (type, label, detail, actor_id, actor_name, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      String(type || "event"),
      String(label || "Action"),
      detail ? String(detail) : null,
      actorId || null,
      String(actorName || "").trim() || "—",
      String(ipAddress || "").trim() || "—",
    ],
  );
}

export function listActivityLogs(limit = 50) {
  return many(
    `SELECT id, type, label, detail,
            actor_id AS "actorId", actor_name AS "actorName",
            ip_address AS "ipAddress", created_at AS "createdAt"
     FROM activity_logs
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [Math.min(Number(limit) || 50, 100)],
  );
}
