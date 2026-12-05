import { AuthManager } from "../auth/authManager.js";
import { ProfileManager } from "../profile/profileManager.js";
import { addonRepository } from "../../data/repository/addonRepository.js";
import { libraryRepository } from "../../data/repository/libraryRepository.js";
import { metaRepository } from "../../data/repository/metaRepository.js";
import { MetaApi } from "../../data/remote/api/metaApi.js";
import { SavedLibraryStore } from "../../data/local/savedLibraryStore.js";
import { WatchProgressStore } from "../../data/local/watchProgressStore.js";
import { WatchedItemsStore } from "../../data/local/watchedItemsStore.js";
import { calendarEpisodes, isCalendarProfileRestricted, selectCalendarTargets } from "./calendarModel.js";
import { calendarCacheFor, loadCalendarSchedules } from "./calendarCache.js";

const MAX_META_ADDONS_PER_TARGET = 2;

export function currentCalendarScope() {
  const profileId = ProfileManager.getActiveProfileId();
  return JSON.stringify([profileId, ProfileManager.getProfileDataVersion(profileId), AuthManager.sessionGeneration]);
}

function matchingAddons(target, addons) {
  const source = target.addonBaseUrl ? addonRepository.canonicalizeUrl(target.addonBaseUrl) : "";
  const matches = [];
  for (const addon of addons) {
    const resolveType = (type) => addonRepository.resolveResourceRequestType(addon, "meta", type, target.id, {
      caseInsensitive: true
    });
    const type = resolveType(target.type) || (target.type === "anime" ? resolveType("series") : "");
    if (!type) continue;
    const owner = (addon.resources || []).some((resource) =>
      resource.name === "meta" && addonRepository.getResourceIdPrefixes(addon, resource).length &&
      addonRepository.resourceSupportsId(addon, resource, target.id, { caseInsensitive: true })
    );
    matches.push({ addon, type, priority: addonRepository.canonicalizeUrl(addon.baseUrl) === source ? 0 : owner ? 1 : 2 });
  }
  return matches.sort((a, b) => a.priority - b.priority).slice(0, MAX_META_ADDONS_PER_TARGET);
}

async function fetchSchedule(target, addons, signal, isCurrent) {
  for (const { addon, type } of matchingAddons(target, addons)) {
    if (!isCurrent()) return null;
    try {
      const result = await MetaApi.getMeta(metaRepository.buildMetaUrl(addon.baseUrl, type, target.id), {
        signal,
        timeoutMs: 6000
      });
      if (!isCurrent()) return null;
      const meta = metaRepository.mapMeta(result?.meta);
      if (!meta) continue;
      return calendarEpisodes(target, meta, addon.baseUrl);
    } catch (_) {
      // Another compatible installed source may have a schedule.
    }
  }
  return null;
}

export async function loadEpisodeCalendar({ signal, isMounted, onUpdate }) {
  const scope = currentCalendarScope();
  const profileId = ProfileManager.getActiveProfileId();
  const isCurrent = () => !signal?.aborted && isMounted() && currentCalendarScope() === scope;
  const profiles = await ProfileManager.getProfiles();
  if (!isCurrent()) return;
  const profile = profiles.find((entry) => String(entry.id) === profileId);
  if (!profile || isCalendarProfileRestricted(profile)) {
    onUpdate({ episodes: [], completed: 0, total: 0, failures: 0, restricted: true });
    return;
  }
  // Existing library source (local, Trakt, Simkl or MDBList), without the
  // library's additional per-title metadata hydration.
  let library;
  let libraryFailed = false;
  try {
    library = await libraryRepository.getItems({ hydrate: false });
  } catch (_) {
    libraryFailed = true;
    library = SavedLibraryStore.listForProfile(profileId);
  }
  if (!isCurrent()) return;
  const targets = selectCalendarTargets({
    library,
    progress: WatchProgressStore.listForProfile(profileId),
    watched: WatchedItemsStore.listForProfile(profileId)
  });
  if (!targets.length) {
    onUpdate({ episodes: [], completed: 0, total: 0, failures: libraryFailed ? 1 : 0 });
    return;
  }
  const addons = await addonRepository.getInstalledAddons({ timeoutMs: 8000 });
  if (!isCurrent()) return;
  // Changing enabled addons invalidates cached schedules, including removed sources.
  const sourceScope = JSON.stringify([scope, addons.map((addon) => addon.baseUrl).sort()]);
  const entries = calendarCacheFor(sourceScope);
  await loadCalendarSchedules(targets, entries, {
    isCurrent,
    onUpdate: (result) => onUpdate({ ...result, failures: result.failures + (libraryFailed ? 1 : 0) }),
    fetchSchedule: (target) => fetchSchedule(target, addons, signal, isCurrent)
  });
}
