import { many, one, run, tx } from "../db/client.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const STATUSES = new Set(["Ouvert", "En cours", "Résolu", "Fermé"]);
const PRIORITIES = new Set(["Basse", "Normale", "Haute", "Urgente"]);

export function mapTicketRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    subject: row.subject || "",
    description: row.description || "",
    clientId: row.client_id ?? null,
    clientName: row.client_name || "",
    status: STATUSES.has(row.status) ? row.status : "Ouvert",
    priority: PRIORITIES.has(row.priority) ? row.priority : "Normale",
    assignee: row.assignee || "",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

export async function listTickets(companyId) {
  const rows = await many(
    `SELECT * FROM support_tickets
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY id DESC`,
    [companyId],
  );
  return rows.map(mapTicketRow);
}

export async function getTicketById(id, companyId) {
  const row = await one(
    `SELECT * FROM support_tickets
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [Number(id), companyId],
  );
  return mapTicketRow(row);
}

function normalizePayload(payload = {}, existing = {}) {
  const subject = String(payload.subject ?? existing.subject ?? "").trim();
  const description = String(
    payload.description ?? existing.description ?? "",
  ).trim();
  const statusRaw = String(payload.status ?? existing.status ?? "Ouvert").trim();
  const priorityRaw = String(
    payload.priority ?? existing.priority ?? "Normale",
  ).trim();
  const clientId =
    payload.clientId !== undefined
      ? payload.clientId == null || payload.clientId === ""
        ? null
        : Number(payload.clientId)
      : existing.clientId ?? null;
  const clientName = String(
    payload.clientName ?? existing.clientName ?? "",
  ).trim();
  const assignee = String(payload.assignee ?? existing.assignee ?? "").trim();

  return {
    subject,
    description,
    status: STATUSES.has(statusRaw) ? statusRaw : "Ouvert",
    priority: PRIORITIES.has(priorityRaw) ? priorityRaw : "Normale",
    clientId: Number.isFinite(clientId) ? clientId : null,
    clientName,
    assignee,
  };
}

/** Le client doit appartenir à l'entreprise ; son nom fait foi. */
async function resolveTicketClient(companyId, fields) {
  if (fields.clientId == null) return fields;
  const client = await one(
    `SELECT nom FROM clients WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [fields.clientId, companyId],
  );
  if (!client) throw httpError(400, "Client introuvable pour cette entreprise");
  return { ...fields, clientName: client.nom || fields.clientName };
}

export async function createTicket(companyId, payload = {}) {
  const fields = await resolveTicketClient(companyId, normalizePayload(payload));
  if (!fields.subject) throw httpError(400, "Le sujet du ticket est requis");

  const { id } = await run(
    `INSERT INTO support_tickets (
      company_id, subject, description, client_id, client_name, status, priority, assignee
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      companyId,
      fields.subject,
      fields.description || null,
      fields.clientId,
      fields.clientName || null,
      fields.status,
      fields.priority,
      fields.assignee || null,
    ],
  );
  return getTicketById(id, companyId);
}

export async function updateTicket(id, companyId, payload = {}) {
  const ticketId = Number(id);
  const existing = await getTicketById(ticketId, companyId);
  if (!existing) throw httpError(404, "Ticket introuvable");

  let fields = normalizePayload(payload, existing);
  if (fields.clientId !== existing.clientId) {
    fields = await resolveTicketClient(companyId, fields);
  }
  if (!fields.subject) throw httpError(400, "Le sujet du ticket est requis");

  await run(
    `UPDATE support_tickets SET
      subject = ?, description = ?, client_id = ?, client_name = ?,
      status = ?, priority = ?, assignee = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
    [
      fields.subject,
      fields.description || null,
      fields.clientId,
      fields.clientName || null,
      fields.status,
      fields.priority,
      fields.assignee || null,
      ticketId,
      companyId,
    ],
  );
  return getTicketById(ticketId, companyId);
}

export async function deleteTicket(id, companyId) {
  const ticketId = Number(id);
  const existing = await getTicketById(ticketId, companyId);
  if (!existing) throw httpError(404, "Ticket introuvable");

  await run(
    `UPDATE support_tickets
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [ticketId, companyId],
  );
  return { id: ticketId, deleted: true };
}

export async function replaceCompanyTickets(companyId, tickets) {
  const list = Array.isArray(tickets) ? tickets : [];
  await tx(async (db) => {
    await db.run(`DELETE FROM support_tickets WHERE company_id = ?`, [companyId]);
    for (const item of list) {
      const fields = normalizePayload(item);
      if (!fields.subject) continue;
      if (item.id != null && Number.isFinite(Number(item.id))) {
        await db.run(
          `INSERT INTO support_tickets (
            id, company_id, subject, description, client_id, client_name, status, priority, assignee
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(item.id),
            companyId,
            fields.subject,
            fields.description || null,
            fields.clientId,
            fields.clientName || null,
            fields.status,
            fields.priority,
            fields.assignee || null,
          ],
        );
      } else {
        await db.run(
          `INSERT INTO support_tickets (
            company_id, subject, description, client_id, client_name, status, priority, assignee
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            companyId,
            fields.subject,
            fields.description || null,
            fields.clientId,
            fields.clientName || null,
            fields.status,
            fields.priority,
            fields.assignee || null,
          ],
        );
      }
    }
  });
  return listTickets(companyId);
}
