import { Router } from "../../navigation/routerState.js";
import { ScreenUtils } from "../../navigation/screen.js";
import { focusWithoutScroll } from "../../navigation/focusWithoutScroll.js";
import { shiftMonth } from "../../../core/calendar/calendarDates.js";
import { currentCalendarScope, loadEpisodeCalendar } from "../../../core/calendar/calendarRepository.js";
import { initialCalendarState, renderCalendar } from "./calendarView.js";

const PAGE_SIZE = 40;

export const CalendarScreen = {
  mount(_params = {}, navigationContext = {}) {
    this.container = document.getElementById("episodeCalendar");
    this.scope = currentCalendarScope();
    this.request = typeof AbortController === "function" ? new AbortController() : null;
    const run = {};
    this.run = run;
    this.state = initialCalendarState();
    const currentMonth = this.state.month;
    this.state.minMonth = shiftMonth(currentMonth, -2);
    this.state.maxMonth = shiftMonth(currentMonth, 12);
    if (navigationContext.isBackNavigation && this.returnState?.scope === this.scope) {
      Object.assign(this.state, this.returnState.selection);
      this.focusKey = this.returnState.focusKey;
    } else {
      this.focusKey = `day:${this.state.selectedDay}`;
    }
    this.returnState = null;
    ScreenUtils.show(this.container);
    this.render();
    this.clickHandler = (event) => {
      const node = event.target.closest?.(".focusable");
      if (node && this.container?.contains(node)) {
        this.focusKey = node.dataset.focusKey;
        this.activate(node);
      }
    };
    this.container.addEventListener("click", this.clickHandler);
    void this.load(run);
  },
  isCurrent(run = this.run) {
    return Boolean(this.container && this.run === run && this.scope === currentCalendarScope());
  },
  async load(run) {
    try {
      await loadEpisodeCalendar({
        signal: this.request?.signal,
        isMounted: () => this.isCurrent(run),
        onUpdate: (result) => {
          if (!this.isCurrent(run)) return;
          Object.assign(this.state, result, { loading: result.completed < result.total });
          this.render();
        }
      });
    } catch (_) {
      if (!this.isCurrent(run)) return;
      this.state.loading = false;
      this.state.failures = Math.max(1, this.state.failures);
      this.render();
    }
  },
  render() {
    if (!this.isCurrent()) return;
    const oldList = this.container.querySelector(".calendar-list-scroll");
    const previousScroll = oldList?.scrollTop || 0;
    const { html, entries } = renderCalendar(this.state);
    this.entries = entries;
    this.container.innerHTML = html;
    const list = this.container.querySelector(".calendar-list-scroll");
    if (list) list.scrollTop = previousScroll;
    const nodes = Array.from(this.container.querySelectorAll(".focusable"));
    const target = nodes.find((node) => node.dataset.focusKey === this.focusKey) ||
      nodes.find((node) => node.dataset.focusKey === `day:${this.state.selectedDay}`) || nodes[0];
    if (target) this.focus(target);
  },
  focus(node) {
    this.container.querySelectorAll(".focusable.focused").forEach((item) => item.classList.remove("focused"));
    node.classList.add("focused");
    this.focusKey = node.dataset.focusKey;
    focusWithoutScroll(node);
    if (node.closest(".calendar-list-scroll")) {
      try {
        node.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch (_) {
        node.scrollIntoView();
      }
    }
  },
  selectMonth(month) {
    if (month < this.state.minMonth || month > this.state.maxMonth) return;
    this.state.month = month;
    this.state.selectedDay = month === this.state.today.slice(0, 7) ? this.state.today : `${month}-01`;
    this.state.limit = PAGE_SIZE;
    this.resetListScroll();
    this.render();
  },
  resetListScroll() {
    const list = this.container.querySelector(".calendar-list-scroll");
    if (list) list.scrollTop = 0;
  },
  activate(node) {
    if (!this.isCurrent()) return;
    const action = node.dataset.action;
    if (action === "back") return Router.back();
    if (action === "previous" || action === "next") return this.selectMonth(shiftMonth(this.state.month, action === "previous" ? -1 : 1));
    if (action === "today") return this.selectMonth(this.state.today.slice(0, 7));
    if (action === "day") {
      this.state.selectedDay = node.dataset.value;
    } else if (action === "month" || action === "agenda") {
      this.state.mode = action;
    } else if (action === "episode") {
      const entry = this.entries[Number(node.dataset.value)];
      if (entry) return this.openEpisode(entry);
      return;
    } else if (action === "more") {
      this.state.limit += PAGE_SIZE;
      this.render();
      return;
    } else {
      return;
    }
    this.state.limit = PAGE_SIZE;
    this.resetListScroll();
    this.render();
  },
  openEpisode(entry) {
    this.returnState = {
      scope: this.scope,
      focusKey: this.focusKey,
      selection: { month: this.state.month, selectedDay: this.state.selectedDay, mode: this.state.mode, limit: this.state.limit }
    };
    return Router.navigate("detail", {
      itemId: entry.id,
      itemType: entry.type,
      fallbackTitle: entry.name,
      addonBaseUrl: entry.addonBaseUrl,
      preferredSeason: entry.season,
      resumeVideoId: entry.videoId,
      resumeSeason: entry.season,
      resumeEpisode: entry.episode
    });
  },
  onKeyDown(event) {
    if (!this.isCurrent()) return;
    if (ScreenUtils.handleDpadNavigation(event, this.container)) {
      const focused = this.container.querySelector(".focusable.focused");
      if (focused) this.focus(focused);
      return;
    }
    if ([13, 23, 66, 160].includes(Number(event?.keyCode || 0))) {
      event.preventDefault?.();
      event.stopPropagation?.();
      const node = this.container.querySelector(".focusable.focused");
      if (node) this.activate(node);
    }
  },
  cleanup() {
    this.run = null;
    this.request?.abort();
    this.request = null;
    if (this.clickHandler) this.container?.removeEventListener("click", this.clickHandler);
    this.clickHandler = null;
    ScreenUtils.hide(this.container);
    if (this.container) this.container.innerHTML = "";
    this.container = null;
    this.state = null;
    this.entries = [];
  }
};
