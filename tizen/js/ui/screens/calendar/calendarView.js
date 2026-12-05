import { I18n } from "../../../i18n/index.js";
import { dayKey, formatCalendarDate, monthDays } from "../../../core/calendar/calendarDates.js";
import { sortCalendarEpisodes } from "../../../core/calendar/calendarModel.js";

export function calendarText(key, fallback, params = {}) {
  return I18n.t(key, params, { fallback });
}

export function escapeCalendarText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

const t = calendarText;
const esc = escapeCalendarText;
function dateLabel(day, options) {
  return formatCalendarDate(day, I18n.getLocale(), options);
}

function button(key, label, options = {}) {
  const { action = key, selected = false, icon = "", iconOnly = false, disabled = false, value = "" } = options;
  return `<button type="button" class="calendar-button${disabled ? "" : " focusable"}${selected ? " selected" : ""}"
    data-focus-key="${esc(key)}" data-action="${esc(action)}" data-value="${esc(value)}"
    ${disabled ? "disabled" : ""}${options.selected != null ? ` aria-pressed="${selected}"` : ""}
    aria-label="${esc(label)}" title="${esc(label)}">
    ${icon ? `<span class="material-icons${iconOnly ? " calendar-icon-only" : ""}" aria-hidden="true">${icon}</span>` : ""}${iconOnly ? "" : esc(label)}
  </button>`;
}

function toolbar(state) {
  const rtl = I18n.isRtl();
  return `<div class="calendar-toolbar">
    ${button("back", t("calendar_back", "Back"), { icon: rtl ? "arrow_forward" : "arrow_back" })}
    <div class="calendar-month-nav">
      ${button("previous", t("calendar_previous_month", "Previous month"), { icon: rtl ? "chevron_right" : "chevron_left", iconOnly: true, disabled: state.month <= state.minMonth })}
      <h2 class="calendar-month-label">${esc(dateLabel(`${state.month}-01`, { month: "long", year: "numeric" }))}</h2>
      ${button("next", t("calendar_next_month", "Next month"), { icon: rtl ? "chevron_left" : "chevron_right", iconOnly: true, disabled: state.month >= state.maxMonth })}
    </div>
    ${button("today", t("calendar_today", "Today"))}
    <div class="calendar-mode-switch">
      ${button("month", t("calendar_month", "Month"), { selected: state.mode === "month" })}
      ${button("agenda", t("calendar_agenda", "Agenda"), { selected: state.mode === "agenda" })}
    </div>
  </div>`;
}

function monthGrid(state, counts) {
  const labels = Array.from({ length: 7 }, (_, index) =>
    `<span class="calendar-weekday">${esc(dateLabel(`2024-01-0${index + 1}`, { weekday: "short" }))}</span>`
  ).join("");
  const days = monthDays(state.month);
  const rows = [];
  for (let i = 0; i < days.length; i += 7) {
    const cells = days.slice(i, i + 7).map((day) => {
      if (!day) return '<span class="calendar-day calendar-blank" aria-hidden="true"></span>';
      const count = counts.get(day) || 0;
      const selected = day === state.selectedDay;
      return `<button type="button" class="calendar-day focusable${selected ? " selected" : ""}${day === state.today ? " calendar-today" : ""}"
        data-focus-key="day:${day}" data-action="day" data-value="${day}" aria-pressed="${selected}"
        aria-label="${esc(dateLabel(day, { weekday: "long", month: "long", day: "numeric" }))} ${count}">
        <span class="calendar-day-number">${esc(dateLabel(day, { day: "numeric" }))}</span>
        ${count ? `<span class="calendar-day-count">${count}</span>` : ""}
      </button>`;
    }).join("");
    rows.push(`<div class="calendar-week">${cells}</div>`);
  }
  return `<div class="calendar-grid"><div class="calendar-week calendar-week-labels">${labels}</div>${rows.join("")}</div>`;
}

function episodeRow(entry, index) {
  const episodeLabel = t("season_episode_format", "S%1$d E%2$d", [entry.season, entry.episode]);
  const time = entry.time == null ? "" : new Date(entry.time).toLocaleTimeString(I18n.getLocale(), {
    hour: "2-digit", minute: "2-digit"
  });
  return `<button type="button" class="calendar-episode focusable" data-action="episode"
    data-focus-key="episode:${esc(JSON.stringify([entry.type, entry.id, entry.videoId]))}" data-value="${index}">
    <span class="calendar-episode-copy"><strong>${esc(entry.name)}</strong>
      <span class="calendar-episode-detail">${esc(episodeLabel)}${entry.title ? ` · ${esc(entry.title)}` : ""}</span></span>
    ${time ? `<span class="calendar-episode-time">${esc(time)}</span>` : ""}
    <span class="material-icons" aria-hidden="true">chevron_right</span>
  </button>`;
}

function episodeList(state, entries) {
  const rows = [];
  let previousDay = "";
  entries.slice(0, state.limit).forEach((entry, index) => {
    if (state.mode === "agenda" && entry.day !== previousDay) {
      rows.push(`<h3 class="calendar-agenda-day">${esc(dateLabel(entry.day, { weekday: "long", month: "long", day: "numeric" }))}</h3>`);
      previousDay = entry.day;
    }
    rows.push(episodeRow(entry, index));
  });
  const title = state.mode === "month"
    ? dateLabel(state.selectedDay, { weekday: "long", month: "long", day: "numeric" })
    : t("calendar_agenda", "Agenda");
  const empty = state.loading ? t("discover_loading", "Loading...") : t("calendar_empty", "No scheduled episodes");
  return `<section class="calendar-list-panel">
    <h2 class="calendar-list-title">${esc(title)}</h2>
    <div class="calendar-list-scroll">${rows.join("") || `<p class="calendar-empty">${esc(empty)}</p>`}
      ${entries.length > state.limit ? button("more", t("calendar_more", "More episodes")) : ""}
    </div>
  </section>`;
}

export function renderCalendar(state) {
  const monthEntries = sortCalendarEpisodes(state.episodes.filter((entry) => entry.day.slice(0, 7) === state.month));
  const counts = new Map();
  monthEntries.forEach((entry) => counts.set(entry.day, (counts.get(entry.day) || 0) + 1));
  const visible = state.mode === "month" ? monthEntries.filter((entry) => entry.day === state.selectedDay) : monthEntries;
  const status = state.loading ? t("discover_loading", "Loading...") + (state.total ? ` ${state.completed}/${state.total}` : "") :
    state.restricted ? t("calendar_unavailable", "Calendar unavailable") :
    state.failures ? t("calendar_partial", "Some schedules could not be loaded") : "";
  return {
    entries: visible.slice(0, state.limit),
    html: `<main class="calendar-shell">
      <header class="calendar-header"><h1>${esc(t("calendar_title", "Episode calendar"))}</h1>
        <span class="calendar-status" role="status">${esc(status)}</span>
      </header>
      ${toolbar(state)}
      <div class="calendar-content${state.mode === "agenda" ? " calendar-agenda-only" : ""}">
        ${state.mode === "month" ? monthGrid(state, counts) : ""}
        ${episodeList(state, visible)}
      </div>
    </main>`
  };
}

export function initialCalendarState(now = new Date()) {
  const today = dayKey(now);
  return { today, month: today.slice(0, 7), selectedDay: today, mode: "month", limit: 40,
    episodes: [], loading: true, completed: 0, total: 0, failures: 0 };
}
