package com.nuvio.app

import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nuvio.app.features.home.ContinueWatchingRailKind
import com.nuvio.app.features.home.HomeCatalogSection
import com.nuvio.app.features.home.HomeRepository
import com.nuvio.app.features.home.KeepHomeCatalogsFreshEffect
import com.nuvio.app.features.home.LoadHomeRepositoriesEffect
import com.nuvio.app.features.home.rememberHomeContinueWatching
import com.nuvio.app.features.watchprogress.ContinueWatchingPreferencesRepository
import nuvio.composeapp.generated.resources.*
import org.jetbrains.compose.resources.stringResource

@Composable
internal fun TelevisionHome(actions: AppTabActions, loading: Boolean, focus: TelevisionPageFocus) {
    LoadHomeRepositoriesEffect()
    KeepHomeCatalogsFreshEffect()
    val state by HomeRepository.uiState.collectAsStateWithLifecycle()
    val preferences by ContinueWatchingPreferencesRepository.uiState.collectAsStateWithLifecycle()
    val continueWatching = rememberHomeContinueWatching()
    val rails = if (preferences.isVisible) continueWatching.rails else emptyList()
    val upcoming = if (preferences.isVisible) continueWatching.upcomingItems else emptyList()
    val sections = remember(state.sections) { state.sections.filter { it.items.isNotEmpty() } }
    val hasRows = rails.isNotEmpty() || upcoming.isNotEmpty() || sections.isNotEmpty()

    LaunchedEffect(state.isLoading, sections.isNotEmpty()) {
        if (!state.isLoading || sections.isNotEmpty()) actions.onInitialHomeContentRendered()
    }
    val listState = rememberLazyListState()
    val firstRow = rails.firstOrNull()?.kind ?: "upcoming".takeIf { upcoming.isNotEmpty() } ?: sections.firstOrNull()?.key
    focus.StartAtFirstRow(firstRow, listState)

    var spotlight by remember { mutableStateOf<TelevisionSpotlight?>(null) }
    val firstTitle = state.heroItems.firstOrNull() ?: sections.firstOrNull()?.items?.firstOrNull()
    if (!hasRows) {
        TelevisionEmptyPage(
            text = when {
                state.isLoading || loading -> stringResource(Res.string.tv_catalog_loading)
                state.errorMessage != null -> stringResource(Res.string.tv_catalog_error)
                else -> stringResource(Res.string.tv_catalog_empty)
            },
            loading = state.isLoading || loading,
            actionLabel = stringResource(Res.string.tv_settings_addons),
            onAction = actions.onAddonsSettingsClick,
        )
        return
    }
    TelevisionBrowsePage(spotlight = spotlight ?: firstTitle?.toSpotlight(), listState = listState) {
        items(rails, key = { "continue-${it.kind}" }, contentType = { "continue" }) { rail ->
            TelevisionContinueRow(
                rowKey = "continue-${rail.kind}",
                title = rail.kind.title(),
                items = rail.items,
                useEpisodeThumbnails = preferences.useEpisodeThumbnails && !preferences.blurNextUp,
                focus = focus,
                startsPage = rail === rails.first(),
                onFocused = { spotlight = it },
                onOpen = { actions.onContinueWatchingClick?.invoke(it) },
                onLongPress = actions.onContinueWatchingLongPress,
            )
        }
        if (upcoming.isNotEmpty()) {
            item(key = "upcoming", contentType = "continue") {
                TelevisionContinueRow(
                    rowKey = "upcoming",
                    title = stringResource(Res.string.upcoming_section_title),
                    items = upcoming,
                    useEpisodeThumbnails = preferences.useEpisodeThumbnails && !preferences.blurNextUp,
                    focus = focus,
                    startsPage = rails.isEmpty(),
                    onFocused = { spotlight = it },
                    onOpen = { actions.onContinueWatchingClick?.invoke(it) },
                    onLongPress = actions.onContinueWatchingLongPress,
                )
            }
        }
        items(sections, key = { "catalog-${it.key}" }, contentType = { "catalog" }) { section ->
            TelevisionPosterRow(
                rowKey = section.key,
                title = section.title,
                items = section.items,
                focus = focus,
                startsPage = rails.isEmpty() && upcoming.isEmpty() && section === sections.first(),
                onFocused = { spotlight = it.toSpotlight() },
                onOpen = { actions.onPosterClick?.invoke(it) },
                onLongPress = actions.onPosterLongClick,
                onShowAll = section.showAll(actions),
            )
        }
    }
}

private fun HomeCatalogSection.showAll(actions: AppTabActions): (() -> Unit)? {
    val open = actions.onCatalogClick ?: return null
    return if (hasMore || availableItemCount > items.size) ({ open(this) }) else null
}

@Composable
private fun ContinueWatchingRailKind.title(): String = stringResource(
    when (this) {
        ContinueWatchingRailKind.COMBINED -> Res.string.compose_settings_page_continue_watching
        ContinueWatchingRailKind.MOVIES -> Res.string.continue_watching_movies_title
        ContinueWatchingRailKind.SERIES -> Res.string.continue_watching_series_title
        ContinueWatchingRailKind.ANIME -> Res.string.continue_watching_anime_title
        ContinueWatchingRailKind.OTHER -> Res.string.continue_watching_other_title
    },
)
