import { many, one, run } from "../db/client.js";
import { sendAgendaNoticeEmail } from "./mailService.js";

const CATEGORIES = {
  "Réunion interne": "orange",
  "Rendez-vous client": "blue",
  "Rendez-vous externe": "green",
  "Point RH": "blue",
  "Atelier interne": "green",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function cleanEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : "";
}

function roleLabel(role) {
  if (role === "company_admin" || role === "admin") return "Administrateur";
  if (role === "rh_manager") return "Ressources humaines";
  return "Collaborateur";
}

function emailFromEmploye(formData) {
  if (!formData) return "";
  try {
    const data = typeof formData === "string" ? JSON.parse(formData) : formData;
    return cleanEmail(data?.personnel?.email || data?.email);
  } catch {
    return "";
  }
}

function mapParticipant(item) {
  if (item && typeof item === "object") {
    const email = cleanEmail(item.email);
    const name = String(item.name || email || "").trim();
    if (!name) return null;
    return {
      name,
      email,
      userId: Number(item.userId) || null,
      employeeId: Number(item.employeeId) || null,
    };
  }
  const text = String(item || "").trim();
  if (!text) return null;
  const email = cleanEmail(text);
  return {
    name: text,
    email,
    userId: null,
    employeeId: null,
  };
}

function readList(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapEvent(row) {
  if (!row) return null;
  const category = CATEGORIES[row.categorie] ? row.categorie : "Réunion interne";
  return {
    id: row.id,
    title: row.titre || "",
    date: String(row.jour || "").slice(0, 10),
    startTime: row.heure_debut || "",
    endTime: row.heure_fin || "",
    allDay: Boolean(row.toute_journee),
    location: row.lieu || "",
    category,
    color: CATEGORIES[category],
    description: row.description || "",
    participants: readList(row.participants).map(mapParticipant).filter(Boolean),
    repeatDays: readList(row.jours_repetition)
      .map((item) => Number(item))
      .filter((day) => day >= 0 && day <= 6),
  };
}

function parseDate(value) {
  const raw = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return raw;
}

function parseTime(value) {
  const match = String(value || "").trim().match(/^(\d{2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${match[1]}:${match[2]}`;
}

function weekdayOf(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).getDay();
}

function normalizePayload(body) {
  const title = String(body?.title || body?.titre || "").trim().slice(0, 160);
  if (!title) throw httpError(400, "Le titre est obligatoire");
  const date = parseDate(body?.date || body?.jour);
  if (!date) throw httpError(400, "La date est invalide");

  const allDay = Boolean(body?.allDay || body?.touteJournee);
  let startTime = allDay ? "00:00" : parseTime(body?.startTime || body?.heureDebut);
  let endTime = allDay ? "23:59" : parseTime(body?.endTime || body?.heureFin);
  if (!startTime || !endTime) throw httpError(400, "L'horaire est invalide");
  if (!allDay && endTime <= startTime) {
    throw httpError(400, "L'heure de fin doit être après l'heure de début");
  }

  const category = String(body?.category || body?.categorie || "Réunion interne").trim();
  if (!CATEGORIES[category]) throw httpError(400, "La catégorie est invalide");

  const participants = (Array.isArray(body?.participants)
    ? body.participants
    : String(body?.participants || "").split(","))
    .map(mapParticipant)
    .filter(Boolean)
    .slice(0, 20);

  const repeatDays = [...new Set(
    (Array.isArray(body?.repeatDays) ? body.repeatDays : [])
      .map((day) => Number(day))
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
  )];
  const repeats = repeatDays.length > 0
    && !(repeatDays.length === 1 && repeatDays[0] === weekdayOf(date));

  return {
    title,
    date,
    startTime,
    endTime,
    allDay: allDay ? 1 : 0,
    location: String(body?.location || body?.lieu || "").trim().slice(0, 160),
    category,
    color: CATEGORIES[category],
    description: String(body?.description || "").trim().slice(0, 2000),
    participants,
    repeatDays: repeats ? JSON.stringify(repeatDays) : null,
  };
}

export async function listAgendaPeople(companyId) {
  const employes = await many(
    `SELECT id, full_name, poste, departement, form_data
     FROM employes
     WHERE company_id = ? AND deleted_at IS NULL
     ORDER BY full_name`,
    [companyId],
  );
  const users = await many(
    `SELECT id, full_name, email, employee_id, role
     FROM users
     WHERE company_id = ? AND status = 'active' AND trim(coalesce(email, '')) <> ''`,
    [companyId],
  );

  const people = [];
  const byEmail = new Map();
  for (const row of employes) {
    const email = emailFromEmploye(row.form_data);
    const detail = [row.poste, row.departement].filter((value) => value && value !== "—").join(" · ");
    const person = {
      key: email || `employe:${row.id}`,
      name: row.full_name,
      email,
      detail,
      userId: null,
      employeeId: row.id,
    };
    people.push(person);
    if (email) byEmail.set(email, person);
  }

  for (const row of users) {
    const email = cleanEmail(row.email);
    if (!email) continue;
    const known = byEmail.get(email)
      || people.find((person) => person.employeeId && person.employeeId === row.employee_id);
    if (known) {
      known.userId = row.id;
      if (!known.email) {
        known.email = email;
        known.key = email;
        byEmail.set(email, known);
      }
      continue;
    }
    const person = {
      key: email,
      name: row.full_name || email,
      email,
      detail: roleLabel(row.role),
      userId: row.id,
      employeeId: row.employee_id || null,
    };
    people.push(person);
    byEmail.set(email, person);
  }

  people.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return people;
}

async function resolveParticipants(companyId, rawList) {
  const people = await listAgendaPeople(companyId);
  const byUser = new Map(people.filter((person) => person.userId).map((person) => [person.userId, person]));
  const byEmploye = new Map(people.filter((person) => person.employeeId).map((person) => [person.employeeId, person]));
  const byEmail = new Map(people.filter((person) => person.email).map((person) => [person.email, person]));
  const resolved = [];
  const seen = new Set();

  for (const item of rawList) {
    const known = (item.userId && byUser.get(item.userId))
      || (item.employeeId && byEmploye.get(item.employeeId))
      || (item.email && byEmail.get(item.email))
      || null;
    const person = known
      ? {
          name: known.name,
          email: known.email,
          userId: known.userId,
          employeeId: known.employeeId,
        }
      : item.email
        ? { name: item.name || item.email, email: item.email, userId: null, employeeId: null }
        : item.name
          ? { name: item.name, email: "", userId: null, employeeId: null }
          : null;
    if (!person?.name) continue;
    const key = person.email || person.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    resolved.push(person);
    if (resolved.length >= 20) break;
  }
  return resolved;
}

function participantKey(person) {
  return person?.email || String(person?.name || "").toLowerCase();
}

function sameMoment(left, right) {
  return left.title === right.title
    && left.date === right.date
    && left.startTime === right.startTime
    && left.endTime === right.endTime
    && Boolean(left.allDay) === Boolean(right.allDay)
    && left.location === right.location
    && left.category === right.category
    && left.description === right.description;
}

function formatWhen(event) {
  const [year, month, day] = String(event.date || "").split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const label = Number.isNaN(date.getTime())
    ? event.date
    : date.toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  if (event.allDay) return `${label} · toute la journée`;
  return `${label} · ${event.startTime} – ${event.endTime}`;
}

async function notifyParticipants({ companyId, actorUserId, kind, event, recipients }) {
  const summary = { sent: 0, failed: 0, skipped: 0 };
  const list = (recipients || []).filter(Boolean);
  if (!list.length) return summary;

  const company = await one("SELECT name FROM companies WHERE id = ?", [companyId]);
  const actor = actorUserId
    ? await one("SELECT full_name FROM users WHERE id = ?", [actorUserId])
    : null;

  for (const person of list) {
    if (!person.email) {
      summary.skipped += 1;
      continue;
    }
    const result = await sendAgendaNoticeEmail({
      to: person.email,
      recipientName: person.name,
      kind,
      title: event.title,
      whenLabel: formatWhen(event),
      location: event.location,
      category: event.category,
      description: event.description,
      companyName: company?.name || "",
      actorName: actor?.full_name || "",
    });
    if (result.sent) summary.sent += 1;
    else summary.failed += 1;
  }
  return summary;
}

function addMail(target, extra) {
  return {
    sent: target.sent + extra.sent,
    failed: target.failed + extra.failed,
    skipped: target.skipped + extra.skipped,
  };
}

export async function listAgendaEvents(companyId) {
  const rows = await many(
    `SELECT * FROM agenda_evenements
     WHERE company_id = ?
     ORDER BY jour, heure_debut, id`,
    [companyId],
  );
  return rows.map(mapEvent);
}

export async function createAgendaEvent(companyId, body, actorUserId) {
  const event = normalizePayload(body);
  const participants = await resolveParticipants(companyId, event.participants);
  const inserted = await run(
    `INSERT INTO agenda_evenements (
      company_id, titre, jour, heure_debut, heure_fin, toute_journee,
      lieu, categorie, couleur, description, participants, jours_repetition
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      companyId,
      event.title,
      event.date,
      event.startTime,
      event.endTime,
      event.allDay,
      event.location,
      event.category,
      event.color,
      event.description,
      JSON.stringify(participants),
      event.repeatDays,
    ],
  );
  const saved = mapEvent(await one(
    "SELECT * FROM agenda_evenements WHERE id = ? AND company_id = ?",
    [inserted.id, companyId],
  ));
  const mail = await notifyParticipants({
    companyId,
    actorUserId,
    kind: "invitation",
    event: saved,
    recipients: saved.participants,
  });
  return { ...saved, mail };
}

export async function updateAgendaEvent(companyId, id, body, actorUserId) {
  const existing = mapEvent(await one(
    "SELECT * FROM agenda_evenements WHERE id = ? AND company_id = ?",
    [id, companyId],
  ));
  if (!existing) throw httpError(404, "Rendez-vous introuvable");
  const event = normalizePayload(body);
  const participants = await resolveParticipants(companyId, event.participants);
  await run(
    `UPDATE agenda_evenements
     SET titre = ?, jour = ?, heure_debut = ?, heure_fin = ?, toute_journee = ?,
         lieu = ?, categorie = ?, couleur = ?, description = ?,
         participants = ?, jours_repetition = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND company_id = ?`,
    [
      event.title,
      event.date,
      event.startTime,
      event.endTime,
      event.allDay,
      event.location,
      event.category,
      event.color,
      event.description,
      JSON.stringify(participants),
      event.repeatDays,
      id,
      companyId,
    ],
  );
  const saved = mapEvent(await one(
    "SELECT * FROM agenda_evenements WHERE id = ? AND company_id = ?",
    [id, companyId],
  ));
  const previousKeys = new Set(existing.participants.map(participantKey));
  const nextKeys = new Set(saved.participants.map(participantKey));
  const added = saved.participants.filter((person) => !previousKeys.has(participantKey(person)));
  const removed = existing.participants.filter((person) => !nextKeys.has(participantKey(person)));
  const kept = saved.participants.filter((person) => previousKeys.has(participantKey(person)));
  let mail = await notifyParticipants({
    companyId,
    actorUserId,
    kind: "invitation",
    event: saved,
    recipients: added,
  });
  mail = addMail(mail, await notifyParticipants({
    companyId,
    actorUserId,
    kind: "annulation",
    event: existing,
    recipients: removed,
  }));
  if (!sameMoment(existing, saved)) {
    mail = addMail(mail, await notifyParticipants({
      companyId,
      actorUserId,
      kind: "modification",
      event: saved,
      recipients: kept,
    }));
  }
  return { ...saved, mail };
}

export async function deleteAgendaEvent(companyId, id, actorUserId) {
  const existing = mapEvent(await one(
    "SELECT * FROM agenda_evenements WHERE id = ? AND company_id = ?",
    [id, companyId],
  ));
  if (!existing) throw httpError(404, "Rendez-vous introuvable");
  await run(
    "DELETE FROM agenda_evenements WHERE id = ? AND company_id = ?",
    [id, companyId],
  );
  const mail = await notifyParticipants({
    companyId,
    actorUserId,
    kind: "annulation",
    event: existing,
    recipients: existing.participants,
  });
  return { ok: true, mail };
}
