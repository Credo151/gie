import React, { useEffect, useMemo, useState } from "react";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import SurfaceModal from "../../components/ui/SurfaceModal";
import PlusIcon from "../../components/icons/PlusIcon";
import { getAgendaEvents } from "../../services/agendaService";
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
  { key: "annee", label: "Année" },
  { key: "mois", label: "Mois" },
  { key: "semaine", label: "Semaine" },
  { key: "jour", label: "Jour" },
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

function formatDateLabel(iso) {
  const date = parseIso(iso);
  return `${date.getDate()} ${MONTHS_FR[date.getMonth()]} ${date.getFullYear()}`;
}

function formatTimeRange(event) {
  return `${event.startTime} - ${event.endTime}`;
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
  const [viewMode, setViewMode] = useState("annee");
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
  const [newEventCategory, setNewEventCategory] = useState("orange");
  const [newEventDescription, setNewEventDescription] = useState("");
  const [newEventParticipants, setNewEventParticipants] = useState("");
  const [newEventAllDay, setNewEventAllDay] = useState(false);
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

  const eventsByDate = useMemo(() => groupEventsByDate(events), [events]);
  const selectedIso = selectedDay || toIso(currentDate);
  const selectedDate = useMemo(() => parseIso(selectedIso), [selectedIso]);
  const activeYear = currentDate.getFullYear();
  const activeMonth = currentDate.getMonth();
  const yearLabel = String(activeYear);
  const monthLabel = `${MONTHS_FR[activeMonth]} ${activeYear}`;

  const currentWeek = useMemo(() => getWeekDays(currentDate), [currentDate]);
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

  const handleOpenAddEvent = (dateIso) => {
    setNewEventDate(dateIso || selectedIso);
    setNewEventTitle("");
    setNewEventStart("09:00");
    setNewEventEnd("10:00");
    setNewEventLocation("");
    setNewEventCategory("orange");
    setNewEventDescription("");
    setNewEventParticipants("");
    setNewEventAllDay(false);
    setNewEventRepeatDays([
      dateIso ? parseIso(dateIso).getDay() : new Date().getDay(),
    ]);
    setModalOpen(true);
  };

  const toggleRepeatDay = (dayIndex) => {
    setNewEventRepeatDays((prev) =>
      prev.includes(dayIndex)
        ? prev.filter((day) => day !== dayIndex)
        : [...prev, dayIndex],
    );
  };

  const handleSaveNewEvent = () => {
    const newEvent = {
      id: `event-${Date.now()}`,
      date: newEventDate,
      startTime: newEventStart,
      endTime: newEventEnd,
      title: newEventTitle || "Nouveau rendez-vous",
      location: newEventLocation || "Lieu à définir",
      category: newEventCategory,
      description: newEventDescription,
      participants: newEventParticipants
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean),
      color: newEventCategory,
    };

    setEvents((prevEvents) => sortEvents([...prevEvents, newEvent]));
    setModalOpen(false);
    setSelectedDay(newEvent.date);
    setCurrentDate(parseIso(newEvent.date));
  };

  const yearEventsByMonth = useMemo(
    () =>
      events.reduce((acc, event) => {
        const date = parseIso(event.date);
        const m = date.getMonth();
        acc[m] = (acc[m] || 0) + 1;
        return acc;
      }, {}),
    [events],
  );

  const previousPeriod = () => {
    if (viewMode === "annee") {
      setCurrentDate((prev) => addYears(prev, -1));
    } else {
      setCurrentDate((prev) => clampDay(addMonths(prev, -1)));
    }
  };

  const nextPeriod = () => {
    if (viewMode === "annee") {
      setCurrentDate((prev) => addYears(prev, 1));
    } else {
      setCurrentDate((prev) => clampDay(addMonths(prev, 1)));
    }
  };

  const selectMonth = (monthIndex) => {
    const nextDate = new Date(
      activeYear,
      monthIndex,
      Math.min(currentDate.getDate(), 28),
    );
    setCurrentDate(nextDate);
    setViewMode("mois");
    setSelectedDay(toIso(clampDay(nextDate)));
  };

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
                to: "/admin/administrations/clients-partenaires",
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
          <div className="administrations-agendas-calendar-title-row">
            <div className="administrations-agendas-calendar-title">
              {viewMode === "annee" ? yearLabel : monthLabel}
            </div>
            <button
              type="button"
              className="administrations-agendas-add-event-button"
              onClick={() => handleOpenAddEvent(selectedIso)}
              aria-label="Ajouter un événement"
            >
              <PlusIcon />
            </button>
          </div>
        </div>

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
                          className={`administrations-agendas-day-badge administrations-agendas-day-badge--${event.color}`}
                        >
                          {event.startTime} • {event.title}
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
                    <span>
                      {
                        WEEKDAYS[
                          new Date(day.iso).getDay() === 0
                            ? 6
                            : new Date(day.iso).getDay() - 1
                        ]
                      }
                    </span>
                    <strong>{new Date(day.iso).getDate()}</strong>
                  </button>
                  <div className="administrations-agendas-week-day__events">
                    {day.events.map((event) => (
                      <div
                        key={event.id}
                        className={`administrations-agendas-event administrations-agendas-event--${event.color}`}
                      >
                        <span>{event.startTime}</span>
                        <div>
                          <strong>{event.title}</strong>
                          <small>{event.location}</small>
                        </div>
                      </div>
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
                      <strong>{event.startTime}</strong>
                      <span> - {event.endTime}</span>
                    </div>
                    <div className="administrations-agendas-day-card__details">
                      <div className="administrations-agendas-day-card__title">
                        {event.title}
                      </div>
                      <div className="administrations-agendas-day-card__meta">
                        <span>{event.location}</span>
                        <span>{event.participants.join(", ")}</span>
                      </div>
                      <p>{event.description}</p>
                    </div>
                    <span
                      className={`administrations-agendas-day-card__chip administrations-agendas-day-card__chip--${event.color}`}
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        className="administrations-agendas-surface"
        ariaLabel="Ajouter un événement"
      >
        <div
          className="administrations-agendas-add-event-modal"
          role="dialog"
          aria-modal="true"
        >
          <div className="administrations-agendas-add-event-modal__header">
            <h2>Ajouter un nouvel événement</h2>
            <button
              type="button"
              className="administrations-agendas-add-event-modal__close"
              onClick={() => setModalOpen(false)}
            >
              ×
            </button>
          </div>

          <div className="administrations-agendas-add-event-modal__body">
            <div className="administrations-agendas-add-event-modal__field administrations-agendas-add-event-modal__field--full">
              <label>Titre de la réunion</label>
              <input
                type="text"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                placeholder="Titre de la réunion..."
              />
            </div>

            <div className="administrations-agendas-add-event-modal__section-row">
              <div className="administrations-agendas-add-event-modal__section-label">
                <span className="administrations-agendas-add-event-modal__section-icon">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 18 18"
                    fill="none"
                    aria-hidden
                  >
                    <path
                      d="M9 1.5a7.5 7.5 0 107.5 7.5A7.509 7.509 0 009 1.5zm.75 8.25H6.75V6.75h1.5V4.5h1.5v5.25z"
                      fill="#8A7E77"
                    />
                  </svg>
                </span>
                <span>Date et heure</span>
              </div>
              <select
                className="administrations-agendas-add-event-modal__timezone"
                value="Europe/Paris"
                disabled
              >
                <option>Fuseau horaire</option>
              </select>
            </div>

            <div className="administrations-agendas-add-event-modal__field">
              <label>Date de la réunion</label>
              <div className="administrations-agendas-add-event-modal__input-with-icon">
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                />
                <span className="administrations-agendas-add-event-modal__input-icon">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden
                  >
                    <path
                      d="M3.333 1.333h.834V2.667H3.333V1.333zm8.5 0h.833V2.667h-.833V1.333zM2.667 4h10.666v8.667H2.667V4zm-1.334.833V13.333c0 .368.3.667.667.667h10.666a.667.667 0 00.667-.667V4.833H1.333zM4 2.667h8V4H4V2.667z"
                      fill="#8A7E77"
                    />
                  </svg>
                </span>
              </div>
            </div>

            <div className="administrations-agendas-add-event-modal__row administrations-agendas-add-event-modal__row--time-range">
              <div className="administrations-agendas-add-event-modal__field">
                <label>De</label>
                <div className="administrations-agendas-add-event-modal__input-with-icon">
                  <input
                    type="time"
                    value={newEventStart}
                    onChange={(e) => setNewEventStart(e.target.value)}
                    disabled={newEventAllDay}
                  />
                  <span className="administrations-agendas-add-event-modal__input-icon">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden
                    >
                      <path
                        d="M8 1.333a6.667 6.667 0 100 13.334A6.667 6.667 0 008 1.333zm.333 7.334H5.333V7.333h2.667V4.333h1.334v4.334z"
                        fill="#8A7E77"
                      />
                    </svg>
                  </span>
                </div>
              </div>
              <div className="administrations-agendas-add-event-modal__field">
                <label>À</label>
                <div className="administrations-agendas-add-event-modal__input-with-icon">
                  <input
                    type="time"
                    value={newEventEnd}
                    onChange={(e) => setNewEventEnd(e.target.value)}
                    disabled={newEventAllDay}
                  />
                  <span className="administrations-agendas-add-event-modal__input-icon">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden
                    >
                      <path
                        d="M8 1.333a6.667 6.667 0 100 13.334A6.667 6.667 0 008 1.333zm.333 7.334H5.333V7.333h2.667V4.333h1.334v4.334z"
                        fill="#8A7E77"
                      />
                    </svg>
                  </span>
                </div>
              </div>
            </div>

            <div className="administrations-agendas-add-event-modal__field">
              <label>Lieu</label>
              <div className="administrations-agendas-add-event-modal__input-with-icon">
                <input
                  type="text"
                  value={newEventLocation}
                  onChange={(e) => setNewEventLocation(e.target.value)}
                  placeholder="Choisir un lieu"
                />
                <span className="administrations-agendas-add-event-modal__input-icon">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden
                  >
                    <path
                      d="M8 1.333a4.667 4.667 0 00-4.667 4.667c0 2.8 3.667 7 4.333 7.667.333-.333 4.333-4.8 4.333-7.667A4.667 4.667 0 008 1.333zm0 6.334a1.334 1.334 0 110-2.668 1.334 1.334 0 010 2.668z"
                      fill="#8A7E77"
                    />
                  </svg>
                </span>
              </div>
            </div>

            <div className="administrations-agendas-add-event-modal__field">
              <label>Participants</label>
              <div className="administrations-agendas-add-event-modal__input-with-icon">
                <input
                  type="text"
                  value={newEventParticipants}
                  onChange={(e) => setNewEventParticipants(e.target.value)}
                  placeholder="Ajouter des participants"
                />
                <span className="administrations-agendas-add-event-modal__input-icon">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden
                  >
                    <path
                      d="M8 8a2.667 2.667 0 100-5.334A2.667 2.667 0 008 8zm0 1.333c-2.333 0-7 1.167-7 3.5v.5h14v-.5c0-2.333-4.667-3.5-7-3.5z"
                      fill="#8A7E77"
                    />
                  </svg>
                </span>
              </div>
            </div>

            {newEventParticipants.trim() && (
              <div className="administrations-agendas-add-event-modal__chips">
                {newEventParticipants
                  .split(",")
                  .map((participant) => participant.trim())
                  .filter(Boolean)
                  .map((participant) => (
                    <span
                      key={participant}
                      className="administrations-agendas-add-event-modal__chip"
                    >
                      <span className="administrations-agendas-add-event-modal__chip-avatar" />
                      {participant}
                    </span>
                  ))}
              </div>
            )}

            <div className="administrations-agendas-add-event-modal__repeat-card">
              <div className="administrations-agendas-add-event-modal__repeat-row">
                <div className="administrations-agendas-add-event-modal__section-label">
                  <span className="administrations-agendas-add-event-modal__section-icon">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      aria-hidden
                    >
                      <path
                        d="M8 3.5a4.5 4.5 0 014.216 3.008h-1.015a3.5 3.5 0 10.423 1.5h2.204c-.35-2.47-2.112-4.455-4.405-4.803V2.5h-1V3.5zm-4.548 3.333l-.983.983A4.5 4.5 0 003.5 10.5h1.016a3.5 3.5 0 11-.423-1.5H1.853c.35 2.47 2.112 4.455 4.405 4.803v2.034h1v-2.034a4.5 4.5 0 01-4.403-4.807z"
                        fill="#8A7E77"
                      />
                    </svg>
                  </span>
                  <span>Répétition</span>
                </div>
                <div className="administrations-agendas-add-event-modal__toggle-row">
                  <span>Toute la journée</span>
                  <button
                    type="button"
                    className={`administrations-agendas-add-event-modal__toggle-button ${newEventAllDay ? "administrations-agendas-add-event-modal__toggle-button--active" : ""}`}
                    onClick={() => setNewEventAllDay((prev) => !prev)}
                  >
                    <span className="administrations-agendas-add-event-modal__toggle-switch" />
                  </button>
                </div>
              </div>
              <div className="administrations-agendas-add-event-modal__repeat-days">
                {["L", "M", "M", "J", "V", "S", "D"].map((label, index) => (
                  <button
                    key={`${label}-${index}`}
                    type="button"
                    className={`administrations-agendas-add-event-modal__weekday ${newEventRepeatDays.includes((index + 1) % 7) ? "administrations-agendas-add-event-modal__weekday--active" : ""}`}
                    onClick={() => toggleRepeatDay((index + 1) % 7)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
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
            <button
              type="button"
              className="administrations-agendas-add-event-modal__save"
              onClick={handleSaveNewEvent}
            >
              Enregistrer
            </button>
          </div>
        </div>
      </SurfaceModal>
    </div>
  );
}
