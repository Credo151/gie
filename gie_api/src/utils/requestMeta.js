import { one } from "../db/client.js";

export function clientIpFromRequest(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().replace(/^::ffff:/i, "");
  }
  const raw = req.ip || req.socket?.remoteAddress || "";
  const ip = String(raw).replace(/^::ffff:/i, "") || "—";
  if (ip === "::1") return "127.0.0.1";
  return ip;
}

export async function actorFromRequest(req) {
  const id = req.user?.sub ? Number(req.user.sub) : null;
  let name = String(req.user?.username || "").trim();

  if (id) {
    const row = await one(
      'SELECT full_name AS "fullName", username FROM users WHERE id = ?',
      [id],
    );
    name = String(row?.fullName || "").trim() || String(row?.username || "").trim() || name;
  }

  return {
    actorId: Number.isFinite(id) ? id : null,
    actorName: name || "—",
  };
}

export async function auditFromRequest(req) {
  return {
    ...(await actorFromRequest(req)),
    ipAddress: clientIpFromRequest(req),
  };
}
