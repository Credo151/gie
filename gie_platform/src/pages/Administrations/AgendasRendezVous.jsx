import React, { useEffect, useMemo, useState } from "react";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import SurfaceModal from "../../components/ui/SurfaceModal";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import PlusIcon from "../../components/icons/PlusIcon";
import {
  createAgendaEvent,
  deleteAgendaEvent,
  getAgendaEvents,
  listAgendaPeople,
  updateAgendaEvent,
} from "../../services/agendaService";
import authService from "../../services/authService";
import { canCompanyGrant } from "../../utils/companyGrants";
import "../../styles/administrations.css";

const WEEKDAYS = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];
const MONTHS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const VIEW_OPTIONS = [
  { key: "apercu", label: "Aperçu" },
  { key: "annee", label: "Année" },
  { key: "mois", label: "Mois" },
  { key: "semaine", label: "Semaine" },
  { key: "jour", label: "Jour" },
];

const SUMMARY_FILTERS = [
  { key: "jour", label: "Aujourd'hui" },
  { key: "semaine", label: "Cette semaine" },
  { key: "mois", label: "Ce mois" },
  { key: "avenir", label: "À venir" },
];

function SummaryIcon({ name }) {
  const props = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };
  if (name === "semaine") {
    return (
      <svg {...props}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
      </svg>
    );
  }
  if (name === "mois") {
    return (
      <svg {...props}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    );
  }
  if (name === "avenir") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v5l3 2" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

const WEEKDAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function participantName(person) {
  if (!person) return "";
  return typeof person === "string" ? person : person.name || person.email || "";
}

function participantKey(person) {
  if (!person || typeof person === "string") return String(person || "").trim().toLowerCase();
  return (person.email || person.name || "").trim().toLowerCase();
}

function mailNotice(mail) {
  if (!mail || (!mail.sent && !mail.failed && !mail.skipped)) return "";
  const parts = [];
  if (mail.sent) {
    parts.push(`E-mail envoyé à ${mail.sent} personne${mail.sent > 1 ? "s" : ""}.`);
  }
  if (mail.skipped) {
    parts.push(`${mail.skipped} personne${mail.skipped > 1 ? "s" : ""} sans adresse e-mail.`);
  }
  if (mail.failed) parts.push("Certains e-mails n'ont pas pu partir.");
  return parts.join(" ");
}

const CATEGORIES = [
  { label: "Réunion interne", color: "orange" },
  { label: "Rendez-vous client", color: "blue" },
  { label: "Rendez-vous externe", color: "green" },
  { label: "Point RH", color: "blue" },
  { label: "Atelier interne", color: "green" },
];

function toIso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseIso(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addMonths(date, offset) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + offset);
  return next;
}

function addYears(date, offset) {
  const next = new Date(date);
  next.setFullYear(next.getFullYear() + offset);
  return next;
}

function addDays(date, offset) {
  const next = new Date(date);
  next.setDate(next.getDate() + offset);
  return next;
}

function sourceIdOf(event) {
  if (event?.sourceId) return event.sourceId;
  return String(event?.id || "").split("@")[0];
}

function expandEvents(events) {
  const result = [];
  for (const event of events) {
    const start = parseIso(event.date);
    if (Number.isNaN(start.getTime())) continue;
    const selected = [...new Set((event.repeatDays || []).map(Number))]
      .filter((day) => day >= 0 && day <= 6);
    const repeats = selected.length > 0
      && !(selected.length === 1 && selected[0] === start.getDay());
    if (!repeats) {
      result.push(event);
      continue;
    }
    const days = new Set(selected);
    days.add(start.getDay());
    const end = new Date(start);
    end.setMonth(end.getMonth() + 24);
    const cursor = new Date(start);
    while (cursor <= end) {
      if (days.has(cursor.getDay())) {
        const iso = toIso(cursor);
        result.push(iso === event.date
          ? event
          : { ...event, date: iso, id: `${event.id}@${iso}`, sourceId: event.id });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return result;
}

function formatWeekTitle(days) {
  const first = days[0];
  const last = days[days.length - 1];
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) {
    return `${first.getDate()} – ${last.getDate()} ${MONTHS_FR[last.getMonth()]} ${last.getFullYear()}`;
  }
  return `${first.getDate()} ${MONTHS_FR[first.getMonth()]} – ${last.getDate()} ${MONTHS_FR[last.getMonth()]} ${last.getFullYear()}`;
}

function getWeekDays(referenceDate) {
  const dayIndex = (referenceDate.getDay() + 6) % 7;
  const monday = new Date(referenceDate);
  monday.setDate(referenceDate.getDate() - dayIndex);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startTime !== b.startTime)
      return a.startTime.localeCompare(b.startTime);
    return a.title.localeCompare(b.title);
  });
}

function groupEventsByDate(events) {
  return events.reduce((acc, event) => {
    const date = event.date;
    acc[date] = acc[date] || [];
    acc[date].push(event);
    return acc;
  }, {});
}

function repeatLabel(days) {
  const ordered = [...new Set((days || []).map(Number))]
    .filter((day) => day >= 0 && day <= 6)
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (ordered.length <= 1) return "";
  return ordered.map((day) => WEEKDAY_NAMES[day]).join(", ");
}

function formatDateLabel(iso) {
  const date = parseIso(iso);
  return `${date.getDate()} ${MONTHS_FR[date.getMonth()]} ${date.getFullYear()}`;
}

const YEAR_WEEKDAYS = ["D", "L", "M", "M", "J", "V", "S"];

function getMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  const firstWeekday = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, index) => {
    const indexInMonth = index - firstWeekday;
    let date;
    let outside = false;

    if (indexInMonth < 0) {
      date = new Date(year, month - 1, daysInPrevMonth + indexInMonth + 1);
      outside = true;
    } else if (indexInMonth >= daysInMonth) {
      date = new Date(year, month + 1, indexInMonth - daysInMonth + 1);
      outside = true;
    } else {
      date = new Date(year, month, indexInMonth + 1);
    }
    return {
      date,
      iso: toIso(date),
      day: date.getDate(),
      outside,
    };
  });
}

function getYearMonthCalendar(year, month) {
  const firstDay = new Date(year, month, 1);
  const firstWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, index) => {
    const dayNumber = index - firstWeekday + 1;
    const isValid = dayNumber > 0 && dayNumber <= daysInMonth;
    const date = new Date(year, month, dayNumber);
    return {
      date,
      iso: toIso(date),
      day: date.getDate(),
      outside: !isValid,
      valid: isValid,
    };
  });
}

function clampDay(date) {
  const candidate = new Date(date);
  const maxDay = new Date(
    candidate.getFullYear(),
    candidate.getMonth() + 1,
    0,
  ).getDate();
  if (candidate.getDate() > maxDay) {
    candidate.setDate(maxDay);
  }
  return candidate;
}

export default function AgendasRendezVous() {
  const user = authService.getUser();
  const peutCreer = canCompanyGrant(user, "administrations.agendas-rendez-vous", "creer");
  const peutModifier = canCompanyGrant(user, "administrations.agendas-rendez-vous", "modifier");
  const peutSupprimer = canCompanyGrant(user, "administrations.agendas-rendez-vous", "supprimer");
  const [viewMode, setViewMode] = useState("apercu");
  const [summaryKey, setSummaryKey] = useState("avenir");
  const [detailEvent, setDetailEvent] = useState(null);
  const [actionMenuId, setActionMenuId] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [newEventDate, setNewEventDate] = useState(toIso(new Date()));
  const [newEventTitle, setNewEventTitle] = useState("");
  const [newEventStart, setNewEventStart] = useState("09:00");
  const [newEventEnd, setNewEventEnd] = useState("10:00");
  const [newEventLocation, setNewEventLocation] = useState("");
  const [newEventCategory, setNewEventCategory] = useState("Réunion interne");
  const [newEventDescription, setNewEventDescription] = useState("");
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [people, setPeople] = useState([]);
  const [participantQuery, setParticipantQuery] = useState("");
  const [participantOpen, setParticipantOpen] = useState(false);
  const [guestDraft, setGuestDraft] = useState("");
  const [guestError, setGuestError] = useState("");
  const [notice, setNotice] = useState("");
  const [newEventAllDay, setNewEventAllDay] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [newEventRepeatDays, setNewEventRepeatDays] = useState([
    new Date().getDay(),
  ]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getAgendaEvents()
      .then((data) => {
        if (!active) return;
        setEvents(sortEvents(data));
        setLoading(false);
        // Toujours initialiser la date sélectionnée sur la date du jour
        if (!selectedDay) {
          const today = new Date();
          const isoToday = toIso(today);
          setSelectedDay(isoToday);
          setCurrentDate(today);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Erreur de chargement");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleEvents = useMemo(() => sortEvents(expandEvents(events)), [events]);
  const eventsByDate = useMemo(() => groupEventsByDate(visibleEvents), [visibleEvents]);
  const selectedIso = selectedDay || toIso(currentDate);
  const activeYear = currentDate.getFullYear();
  const activeMonth = currentDate.getMonth();
  const yearLabel = String(activeYear);
  const monthLabel = `${MONTHS_FR[activeMonth]} ${activeYear}`;

  const currentWeek = useMemo(() => getWeekDays(currentDate), [currentDate]);
  const periodTitle = viewMode === "apercu"
    ? "Aperçu"
    : viewMode === "annee"
      ? yearLabel
      : viewMode === "semaine"
        ? formatWeekTitle(currentWeek)
        : viewMode === "jour"
          ? formatDateLabel(selectedIso)
          : monthLabel;
  const agendaSummary = useMemo(() => {
    const today = toIso(new Date());
    const week = new Set(getWeekDays(new Date()).map(toIso));
    const month = today.slice(0, 7);
    return {
      jour: visibleEvents.filter((event) => event.date === today),
      semaine: visibleEvents.filter((event) => week.has(event.date)),
      mois: visibleEvents.filter((event) => event.date.slice(0, 7) === month),
      avenir: visibleEvents.filter((event) => event.date >= today),
    };
  }, [visibleEvents]);
  const summaryEvents = agendaSummary[summaryKey] || [];
  const currentWeekEvents = useMemo(
    () =>
      currentWeek.map((date) => ({
        date,
        iso: toIso(date),
        events: eventsByDate[toIso(date)] || [],
      })),
    [currentWeek, eventsByDate],
  );

  const visibleDayEvents = useMemo(
    () => eventsByDate[selectedIso] || [],
    [eventsByDate, selectedIso],
  );

  const reloadEvents = async () => {
    const data = await getAgendaEvents();
    setEvents(sortEvents(Array.isArray(data) ? data : []));
  };

  const openForm = (event, dateIso) => {
    const date = dateIso || event?.date || selectedIso;
    const knownCategory = CATEGORIES.some((item) => item.label === event?.category);
    setEditingId(event ? sourceIdOf(event) : null);
    setNewEventDate(date);
    setNewEventTitle(event?.title || "");
    setNewEventStart(event && !event.allDay ? event.startTime || "09:00" : "09:00");
    setNewEventEnd(event && !event.allDay ? event.endTime || "10:00" : "10:00");
    setNewEventLocation(event?.location && event.location !== "Lieu à définir" ? event.location : "");
    setNewEventCategory(knownCategory ? event.category : "Réunion interne");
    setNewEventDescription(event?.description || "");
    setSelectedParticipants(
      (event?.participants || [])
        .map((item) => {
          const person = typeof item === "string"
            ? { name: item, email: EMAIL_PATTERN.test(item) ? item.toLowerCase() : "" }
            : {
                name: item?.name || item?.email || "",
                email: item?.email || "",
                userId: item?.userId || null,
                employeeId: item?.employeeId || null,
                detail: item?.detail || "",
              };
          return { ...person, key: participantKey(person) };
        })
        .filter((person) => person.name),
    );
    setParticipantQuery("");
    setParticipantOpen(false);
    setGuestDraft("");
    setGuestError("");
    setNewEventAllDay(Boolean(event?.allDay));
    setNewEventRepeatDays(event?.repeatDays?.length ? event.repeatDays : [parseIso(date).getDay()]);
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenAddEvent = (dateIso) => openForm(null, dateIso || selectedIso);
  const handleOpenEdit = (event) => openForm(event, event.date);

  const toggleRepeatDay = (dayIndex) => {
    setNewEventRepeatDays((prev) =>
      prev.includes(dayIndex)
        ? prev.filter((day) => day !== dayIndex)
        : [...prev, dayIndex],
    );
  };

  useEffect(() => {
    if (!modalOpen) return undefined;
    let active = true;
    listAgendaPeople()
      .then((list) => {
        if (active) setPeople(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setPeople([]);
      });
    return () => {
      active = false;
    };
  }, [modalOpen]);

  const participantChoices = useMemo(() => {
    const query = participantQuery.trim().toLowerCase();
    const taken = new Set(selectedParticipants.map((person) => person.key));
    return people
      .filter((person) => !taken.has(person.key) && (
        !query
        || person.name.toLowerCase().includes(query)
        || person.email.toLowerCase().includes(query)
        || (person.detail || "").toLowerCase().includes(query)
      ))
      .slice(0, 8);
  }, [people, participantQuery, selectedParticipants]);

  const addParticipant = (person) => {
    setSelectedParticipants((prev) => (
      prev.some((item) => item.key === person.key) ? prev : [...prev, person]
    ));
    setParticipantQuery("");
    setParticipantOpen(false);
  };

  const addGuestEmail = (raw = guestDraft) => {
    const email = String(raw || "").trim().toLowerCase();
    if (!email) {
      setGuestError("Indiquez une adresse e-mail.");
      return null;
    }
    if (!EMAIL_PATTERN.test(email)) {
      setGuestError("Indiquez une adresse e-mail valide.");
      return null;
    }
    const known = people.find((person) => person.email === email);
    const person = known || {
      key: email,
      name: email,
      email,
      detail: "Invité externe",
    };
    setGuestError("");
    setGuestDraft("");
    setSelectedParticipants((prev) => (
      prev.some((item) => item.key === person.key) ? prev : [...prev, person]
    ));
    return person;
  };

  const handleSaveNewEvent = async () => {
    if (!newEventTitle.trim()) {
      setFormError("Indiquez un titre.");
      return;
    }
    const pendingEmail = guestDraft.trim().toLowerCase();
    let participants = selectedParticipants;
    if (pendingEmail) {
      if (!EMAIL_PATTERN.test(pendingEmail)) {
        setGuestError("Indiquez une adresse e-mail valide.");
        return;
      }
      const known = people.find((person) => person.email === pendingEmail);
      const person = known || {
        key: pendingEmail,
        name: pendingEmail,
        email: pendingEmail,
        detail: "Invité externe",
      };
      if (!participants.some((item) => item.key === person.key)) {
        participants = [...participants, person];
      }
    }
    const payload = {
      title: newEventTitle.trim(),
      date: newEventDate,
      startTime: newEventStart,
      endTime: newEventEnd,
      allDay: newEventAllDay,
      location: newEventLocation.trim(),
      category: newEventCategory,
      description: newEventDescription.trim(),
      participants: participants.map((person) => ({
        name: person.name,
        email: person.email || "",
        userId: person.userId || null,
        employeeId: person.employeeId || null,
      })),
      repeatDays: newEventRepeatDays,
    };
    setSaving(true);
    setFormError("");
    try {
      const saved = editingId
        ? await updateAgendaEvent(editingId, payload)
        : await createAgendaEvent(payload);
      await reloadEvents();
      setNotice(mailNotice(saved?.mail, editingId ? "modification" : "invitation"));
      setModalOpen(false);
      setSelectedDay(newEventDate);
      setCurrentDate(parseIso(newEventDate));
      setError(null);
    } catch (err) {
      setFormError(err?.message || "Impossible d'enregistrer le rendez-vous");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (event) => {
    const repeats = (event.repeatDays || []).length > 1;
    const message = repeats
      ? `Supprimer « ${event.title} » et ses répétitions ?`
      : `Supprimer « ${event.title} » ?`;
    if (!window.confirm(message)) return;
    try {
      const result = await deleteAgendaEvent(sourceIdOf(event));
      setNotice(mailNotice(result?.mail, "annulation"));
      if (String(editingId) === String(sourceIdOf(event))) setModalOpen(false);
      await reloadEvents();
      setError(null);
    } catch (err) {
      setError(err?.message || "Impossible de supprimer le rendez-vous");
    }
  };

  const movePeriod = (direction) => {
    const next = viewMode === "annee"
      ? addYears(currentDate, direction)
      : viewMode === "mois"
        ? clampDay(addMonths(currentDate, direction))
        : viewMode === "semaine"
          ? addDays(currentDate, direction * 7)
          : addDays(currentDate, direction);
    setCurrentDate(next);
    if (viewMode !== "annee") setSelectedDay(toIso(next));
  };

  const previousPeriod = () => movePeriod(-1);
  const nextPeriod = () => movePeriod(1);

  const onDaySelect = (iso) => {
    setSelectedDay(iso);
    setCurrentDate(parseIso(iso));
  };

  return (
    <div className="administrations-agendas-rendezvous administrations-page-body">
      <ListPageHeader
        className="administrations-agendas-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Administrations",
                to: "/admin/administrations/gestion-contrats",
              },
              { label: "Agendas et rendez-vous", current: true },
            ]}
          />
        }
        title="Agendas et rendez-vous"
        actions={
          <div className="administrations-agendas-view-switch">
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={
                  option.key === viewMode
                    ? "administrations-agendas-view-switch__button administrations-agendas-view-switch__button--active"
                    : "administrations-agendas-view-switch__button"
                }
                onClick={() => setViewMode(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="administrations-agendas-calendar-card">
        <div className="administrations-agendas-calendar-card__top">
          {viewMode === "apercu" ? <div /> : (
          <div className="administrations-agendas-calendar-controls">
            <button
              type="button"
              className="administrations-agendas-nav-button"
              onClick={previousPeriod}
              aria-label="Période précédente"
            >
              <span className="administrations-agendas-nav-icon">‹</span>
            </button>
            {viewMode === "annee" && (
              <button
                type="button"
                className="administrations-agendas-today-button"
                onClick={() => {
                  const today = new Date();
                  setCurrentDate(today);
                  setSelectedDay(toIso(today));
                }}
              >
                Aujourd'hui
              </button>
            )}
            <button
              type="button"
              className="administrations-agendas-nav-button"
              onClick={nextPeriod}
              aria-label="Période suivante"
            >
              <span className="administrations-agendas-nav-icon">›</span>
            </button>
          </div>
          )}
          <div className="administrations-agendas-calendar-title-row">
            <div className="administrations-agendas-calendar-title">
              {periodTitle}
            </div>
            {peutCreer ? (
            <button
              type="button"
              className="administrations-agendas-add-event-button"
              onClick={() => handleOpenAddEvent(selectedIso)}
              aria-label="Ajouter un événement"
            >
              <PlusIcon />
            </button>
            ) : null}
          </div>
        </div>

        {loading ? <p className="administrations-agendas-status">Chargement des rendez-vous…</p> : null}
        {error ? <p className="administrations-agendas-status administrations-agendas-status--error">{error}</p> : null}
        {notice ? <p className="administrations-agendas-status">{notice}</p> : null}

        {viewMode === "apercu" && (
          <div className="administrations-agendas-overview">
            <div className="administrations-agendas-summary">
              {SUMMARY_FILTERS.map((filter) => {
                const list = agendaSummary[filter.key] || [];
                return (
                  <button
                    key={filter.key}
                    type="button"
                    className={`administrations-agendas-summary__card ${summaryKey === filter.key ? "administrations-agendas-summary__card--active" : ""}`}
                    onClick={() => setSummaryKey(filter.key)}
                    aria-pressed={summaryKey === filter.key}
                  >
                    <span className="administrations-agendas-summary__body">
                      <span className="administrations-agendas-summary__label">{filter.label}</span>
                      <strong>{list.length}</strong>
                      <small>{list[0]?.title || "Rien de prévu"}</small>
                    </span>
                    <span className="administrations-agendas-summary__icon">
                      <SummaryIcon name={filter.key} />
                    </span>
                  </button>
                );
              })}
            </div>

            <h3 className="administrations-agendas-board__title">
              {SUMMARY_FILTERS.find((filter) => filter.key === summaryKey)?.label}
            </h3>
            <div className="administrations-agendas-board">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Horaire</th>
                    <th>Titre</th>
                    <th>Catégorie</th>
                    <th>Lieu</th>
                    <th>Participants</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryEvents.length ? summaryEvents.map((event) => (
                    <tr key={event.id}>
                      <td>{formatDateLabel(event.date)}</td>
                      <td>{event.allDay ? "Journée" : `${event.startTime} – ${event.endTime}`}</td>
                      <td>{event.title}</td>
                      <td>{event.category}</td>
                      <td>{event.location || "—"}</td>
                      <td>{(event.participants || []).length}</td>
                      <td>
                        <RowActionsMenu
                          open={actionMenuId === event.id}
                          onOpenChange={(next) => setActionMenuId(next ? event.id : null)}
                          triggerClassName="products-actions-trigger administrations-agendas-actions__trigger"
                          panelClassName="administrations-agendas-actions"
                          items={[
                            { key: "details", label: "Détails", icon: "eye" },
                            ...(peutModifier ? [{ key: "edit", label: "Modifier", icon: "edit" }] : []),
                            ...(peutSupprimer ? [{ key: "delete", label: "Supprimer", icon: "trash", danger: true }] : []),
                          ]}
                          onAction={(key) => {
                            if (key === "details") setDetailEvent(event);
                            if (key === "edit") handleOpenEdit(event);
                            if (key === "delete") handleDeleteEvent(event);
                          }}
                        />
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={7} className="administrations-agendas-board__empty">Aucun rendez-vous pour cette période.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {viewMode === "annee" && (
          <div className="administrations-agendas-year-view">
            <div className="administrations-agendas-year-grid">
              {MONTHS_FR.map((monthName, index) => (
                <div
                  key={monthName}
                  className="administrations-agendas-year-month"
                >
                  <div className="administrations-agendas-year-month-title">
                    {monthName}
                  </div>
                  <div className="administrations-agendas-year-month-weekdays">
                    {YEAR_WEEKDAYS.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                  <div className="administrations-agendas-year-month-grid">
                    {getYearMonthCalendar(activeYear, index).map(
                      (cell, cellIndex) => {
                        const isToday = cell.iso === toIso(new Date());
                        const isSelected = cell.iso === selectedIso;
                        return (
                          <button
                            key={`${monthName}-${cellIndex}`}
                            type="button"
                            className={`administrations-agendas-year-month-cell ${cell.outside ? "administrations-agendas-year-month-cell--outside" : ""} ${isToday ? "administrations-agendas-year-month-cell--today" : ""} ${isSelected ? "administrations-agendas-year-month-cell--selected" : ""}`}
                            onClick={() => cell.valid && onDaySelect(cell.iso)}
                            onDoubleClick={() => {
                              if (!cell.valid) return;
                              onDaySelect(cell.iso);
                              setViewMode("jour");
                            }}
                            disabled={!cell.valid}
                          >
                            {cell.day}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {viewMode === "mois" && (
          <div className="administrations-agendas-calendar">
            <div className="administrations-agendas-calendar__weekdays">
              {WEEKDAYS.map((weekday) => (
                <div
                  key={weekday}
                  className="administrations-agendas-calendar__weekday"
                >
                  {weekday}
                </div>
              ))}
            </div>
            <div className="administrations-agendas-calendar__grid">
              {getMonthGrid(activeYear, activeMonth).map((cell) => {
                const dayEvents = eventsByDate[cell.iso] || [];
                const isSelected = cell.iso === selectedIso;
                const isToday = cell.iso === toIso(new Date());
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={`administrations-agendas-calendar__cell ${cell.outside ? "administrations-agendas-calendar__cell--outside" : ""} ${isSelected ? "administrations-agendas-calendar__cell--selected" : ""}`}
                    onClick={() => onDaySelect(cell.iso)}
                    onDoubleClick={() => {
                      onDaySelect(cell.iso);
                      setViewMode("jour");
                    }}
                  >
                    <div
                      className={`administrations-agendas-calendar__cell-number ${isToday ? "administrations-agendas-calendar__cell-number--today" : ""}`}
                    >
                      {cell.day}
                    </div>
                    <div className="administrations-agendas-calendar__events">
                      {dayEvents.slice(0, 2).map((event) => (
                        <span
                          key={event.id}
                          className={`administrations-agendas-day-badge administrations-agendas-day-badge--${event.color || "orange"}`}
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            handleOpenEdit(event);
                          }}
                        >
                          {event.allDay ? "Journée" : event.startTime} • {event.title}
                        </span>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="administrations-agendas-day-badge administrations-agendas-day-badge--more">
                          +{dayEvents.length - 2} rdv
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {viewMode === "semaine" && (
          <div className="administrations-agendas-week-layout">
            <div className="administrations-agendas-week-grid">
              {currentWeekEvents.map((day) => (
                <div key={day.iso} className="administrations-agendas-week-day">
                  <button
                    type="button"
                    className={`administrations-agendas-week-day__header ${day.iso === selectedIso ? "administrations-agendas-week-day__header--active" : ""}`}
                    onClick={() => onDaySelect(day.iso)}
                  >
                    <span>{WEEKDAYS[(parseIso(day.iso).getDay() + 6) % 7]}</span>
                    <strong>{parseIso(day.iso).getDate()}</strong>
                  </button>
                  <div className="administrations-agendas-week-day__events">
                    {day.events.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        className={`administrations-agendas-event administrations-agendas-event--${event.color || "orange"}`}
                        onClick={() => handleOpenEdit(event)}
                      >
                        <span>{event.allDay ? "Journée" : event.startTime}</span>
                        <div>
                          <strong>{event.title}</strong>
                          <small>{event.location}</small>
                        </div>
                      </button>
                    ))}
                    {!day.events.length && (
                      <div className="administrations-agendas-week-empty">
                        Aucun rendez-vous
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {viewMode === "jour" && (
          <div className="administrations-agendas-day-panel">
            <div className="administrations-agendas-day-panel__title">
              {formatDateLabel(selectedIso)}
            </div>
            <div className="administrations-agendas-day-panel__content">
              {visibleDayEvents.length ? (
                visibleDayEvents.map((event) => (
                  <div
                    key={event.id}
                    className="administrations-agendas-day-card"
                  >
                    <div className="administrations-agendas-day-card__time">
                      <strong>{event.allDay ? "Journée" : event.startTime}</strong>
                      {event.allDay ? null : <span> - {event.endTime}</span>}
                    </div>
                    <div className="administrations-agendas-day-card__details">
                      <div className="administrations-agendas-day-card__title">
                        {event.title}
                      </div>
                      <div className="administrations-agendas-day-card__meta">
                        {event.location ? <span>{event.location}</span> : null}
                        {(event.participants || []).length ? (
                          <span>{event.participants.map(participantName).filter(Boolean).join(", ")}</span>
                        ) : null}
                      </div>
                      {event.description ? <p>{event.description}</p> : null}
                      <div className="administrations-agendas-day-card__actions">
                        {peutModifier ? (
                          <button type="button" onClick={() => handleOpenEdit(event)}>Modifier</button>
                        ) : null}
                        {peutSupprimer ? (
                          <button type="button" onClick={() => handleDeleteEvent(event)}>Supprimer</button>
                        ) : null}
                      </div>
                    </div>
                    <span
                      className={`administrations-agendas-day-card__chip administrations-agendas-day-card__chip--${event.color || "orange"}`}
                    >
                      {event.category}
                    </span>
                  </div>
                ))
              ) : (
                <div className="administrations-agendas-day-panel__empty">
                  Aucun rendez-vous pour cette journée.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <SurfaceModal
        open={Boolean(detailEvent)}
        onClose={() => setDetailEvent(null)}
        className="administrations-agendas-surface"
        ariaLabel="Détail du rendez-vous"
      >
        {detailEvent ? (
          <div className="administrations-agendas-detail">
            <div className="administrations-agendas-detail__header">
              <h2>{detailEvent.title}</h2>
              <button type="button" onClick={() => setDetailEvent(null)} aria-label="Fermer">×</button>
            </div>
            <dl>
              <div>
                <dt>Date</dt>
                <dd>{formatDateLabel(detailEvent.date)}</dd>
              </div>
              <div>
                <dt>Horaire</dt>
                <dd>{detailEvent.allDay ? "Toute la journée" : `${detailEvent.startTime} – ${detailEvent.endTime}`}</dd>
              </div>
              <div>
                <dt>Catégorie</dt>
                <dd>{detailEvent.category}</dd>
              </div>
              <div>
                <dt>Lieu</dt>
                <dd>{detailEvent.location || "—"}</dd>
              </div>
              <div>
                <dt>Participants</dt>
                <dd>
                  {(detailEvent.participants || []).map(participantName).filter(Boolean).join(", ") || "—"}
                </dd>
              </div>
              {repeatLabel(detailEvent.repeatDays) ? (
                <div>
                  <dt>Répétition</dt>
                  <dd>{repeatLabel(detailEvent.repeatDays)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Description</dt>
                <dd>{detailEvent.description || "—"}</dd>
              </div>
            </dl>
            <div className="administrations-agendas-detail__footer">
              <button type="button" onClick={() => setDetailEvent(null)}>Fermer</button>
              {peutModifier ? (
              <button
                type="button"
                onClick={() => {
                  const event = detailEvent;
                  setDetailEvent(null);
                  handleOpenEdit(event);
                }}
              >
                Modifier
              </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SurfaceModal>

      <SurfaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        className="administrations-agendas-surface"
        ariaLabel={editingId ? "Modifier le rendez-vous" : "Ajouter un rendez-vous"}
      >
        <div
          className="administrations-agendas-add-event-modal"
          role="dialog"
          aria-modal="true"
        >
          <div className="administrations-agendas-add-event-modal__header">
            <h2>{editingId ? "Modifier le rendez-vous" : "Ajouter un rendez-vous"}</h2>
            <button
              type="button"
              className="administrations-agendas-add-event-modal__close"
              onClick={() => setModalOpen(false)}
            >
              ×
            </button>
          </div>

          <div className="administrations-agendas-add-event-modal__body">
            <div className="administrations-agendas-add-event-modal__when">
              <label className="administrations-agendas-add-event-modal__field">
                <span>Titre</span>
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Ex. Point commercial"
                />
              </label>

              <label className="administrations-agendas-add-event-modal__field">
                <span>Catégorie</span>
                <select
                  value={newEventCategory}
                  onChange={(e) => setNewEventCategory(e.target.value)}
                >
                  {CATEGORIES.map((item) => (
                    <option key={item.label} value={item.label}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="administrations-agendas-add-event-modal__when">
              <label className="administrations-agendas-add-event-modal__field">
                <span>Date</span>
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                />
              </label>
              <div className="administrations-agendas-add-event-modal__all-day">
                <span>Toute la journée</span>
                <button
                  type="button"
                  className={`administrations-agendas-add-event-modal__switch ${newEventAllDay ? "administrations-agendas-add-event-modal__switch--on" : ""}`}
                  aria-pressed={newEventAllDay}
                  onClick={() => setNewEventAllDay((prev) => !prev)}
                >
                  <span className="administrations-agendas-add-event-modal__switch-knob" />
                </button>
              </div>
            </div>

            {newEventAllDay ? null : (
              <div className="administrations-agendas-add-event-modal__when">
                <label className="administrations-agendas-add-event-modal__field">
                  <span>De</span>
                  <input
                    type="time"
                    value={newEventStart}
                    onChange={(e) => setNewEventStart(e.target.value)}
                  />
                </label>
                <label className="administrations-agendas-add-event-modal__field">
                  <span>À</span>
                  <input
                    type="time"
                    value={newEventEnd}
                    onChange={(e) => setNewEventEnd(e.target.value)}
                  />
                </label>
              </div>
            )}

            <div className="administrations-agendas-add-event-modal__when">
              <label className="administrations-agendas-add-event-modal__field">
                <span>Lieu</span>
                <input
                  type="text"
                  value={newEventLocation}
                  onChange={(e) => setNewEventLocation(e.target.value)}
                  placeholder="Salle, adresse ou visio"
                />
              </label>

              <div className="administrations-agendas-add-event-modal__field administrations-agendas-add-event-modal__people-field">
                <span>Participants</span>
                <div className="administrations-agendas-add-event-modal__people-anchor">
                <input
                  type="text"
                  value={participantQuery}
                  onChange={(e) => {
                    setParticipantQuery(e.target.value);
                    setParticipantOpen(true);
                  }}
                  onFocus={() => setParticipantOpen(true)}
                  onBlur={() => setParticipantOpen(false)}
                  placeholder="Choisir une personne"
                  aria-expanded={participantOpen}
                  autoComplete="off"
                />
                {participantOpen && participantChoices.length ? (
                  <ul className="administrations-agendas-add-event-modal__people" role="listbox">
                    {participantChoices.map((person) => (
                      <li key={person.key}>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => addParticipant(person)}
                        >
                          <strong>{person.name}</strong>
                          <span>{person.detail || person.email}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                </div>
              </div>
            </div>

            <div className="administrations-agendas-add-event-modal__guest-line">
              <label htmlFor="agenda-guest-email">E-mail externe</label>
              <input
                id="agenda-guest-email"
                type="email"
                value={guestDraft}
                onChange={(e) => {
                  setGuestDraft(e.target.value);
                  if (guestError) setGuestError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addGuestEmail();
                  }
                }}
                placeholder="prenom@exemple.com"
                autoComplete="off"
              />
              <button
                type="button"
                className="administrations-agendas-add-event-modal__guest-add"
                onClick={() => addGuestEmail()}
              >
                Ajouter
              </button>
              {guestError ? <p className="administrations-agendas-add-event-modal__guest-error">{guestError}</p> : null}
            </div>

            {selectedParticipants.length ? (
              <div className="administrations-agendas-add-event-modal__chips">
                {selectedParticipants.map((person) => (
                  <span key={person.key} className="administrations-agendas-add-event-modal__chip">
                    {person.name}
                    <button
                      type="button"
                      aria-label={`Retirer ${person.name}`}
                      onClick={() => setSelectedParticipants((prev) => prev.filter((item) => item.key !== person.key))}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <fieldset
              className="administrations-agendas-add-event-modal__repeat-card"
              title="Plusieurs jours cochés répètent le rendez-vous chaque semaine."
            >
              <legend>Répétition</legend>
              <div className="administrations-agendas-add-event-modal__repeat-days">
                {["L", "M", "M", "J", "V", "S", "D"].map((label, index) => {
                  const day = (index + 1) % 7;
                  const active = newEventRepeatDays.includes(day);
                  return (
                    <button
                      key={`${label}-${index}`}
                      type="button"
                      aria-pressed={active}
                      className={`administrations-agendas-add-event-modal__weekday ${active ? "administrations-agendas-add-event-modal__weekday--active" : ""}`}
                      onClick={() => toggleRepeatDay(day)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="administrations-agendas-add-event-modal__field">
              <span>Description</span>
              <textarea
                value={newEventDescription}
                onChange={(e) => setNewEventDescription(e.target.value)}
                placeholder="Ordre du jour, contexte…"
              />
            </label>
            {formError ? <p className="administrations-agendas-add-event-modal__error">{formError}</p> : null}
          </div>

          <div className="administrations-agendas-add-event-modal__footer">
            <button
              type="button"
              className="administrations-agendas-add-event-modal__cancel"
              onClick={() => setModalOpen(false)}
            >
              Annuler
            </button>
            <div style={{ flex: 1 }} />
            {editingId ? (
              <button
                type="button"
                className="administrations-agendas-add-event-modal__delete"
                onClick={() => handleDeleteEvent({
                  id: editingId,
                  title: newEventTitle || "ce rendez-vous",
                  repeatDays: newEventRepeatDays,
                })}
              >
                Supprimer
              </button>
            ) : null}
            <button
              type="button"
              className="administrations-agendas-add-event-modal__save"
              onClick={handleSaveNewEvent}
              disabled={saving}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </SurfaceModal>
    </div>
  );
}
