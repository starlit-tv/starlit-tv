package com.nuvio.app

import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nuvio.app.core.ui.withDuplicateSafeLazyKeys
import com.nuvio.app.features.library.LibraryRepository
import com.nuvio.app.features.library.LibrarySection
import com.nuvio.app.features.library.toMetaPreview
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.compose_nav_home
import nuvio.composeapp.generated.resources.tv_library_all
import nuvio.composeapp.generated.resources.tv_library_empty
import nuvio.composeapp.generated.resources.tv_library_loading
import org.jetbrains.compose.resources.stringResource

@Composable
internal fun TelevisionLibrary(actions: AppTabActions, focus: TelevisionPageFocus) {
    val state by LibraryRepository.uiState.collectAsStateWithLifecycle()
    val libraryTitle = stringResource(Res.string.tv_library_all)
    val sections = remember(state.sections, state.items, libraryTitle) {
        state.sections.ifEmpty { listOf(LibrarySection("all", libraryTitle, state.items)) }
            .filter { it.items.isNotEmpty() }
            .withDuplicateSafeLazyKeys { it.type }
    }
    focus.StartWhen(sections.isNotEmpty())
    if (sections.isEmpty()) {
        TelevisionEmptyPage(
            text = stringResource(if (state.isLoading) Res.string.tv_library_loading else Res.string.tv_library_empty),
            loading = state.isLoading,
            actionLabel = stringResource(Res.string.compose_nav_home),
            onAction = { actions.onTabSelected(AppScreenTab.Home) },
        )
        return
    }
    var spotlight by remember { mutableStateOf<TelevisionSpotlight?>(null) }
    val first = remember(sections) { sections.first().value.items.first().toMetaPreview().toSpotlight() }
    TelevisionBrowsePage(spotlight = spotlight ?: first) {
        itemsIndexed(sections, key = { _, keyed -> "library-${keyed.lazyKey}" }) { index, keyed ->
            val section = keyed.value
            val previews = remember(section.items) { section.items.map { it.toMetaPreview() } }
            val itemFor = { type: String, id: String -> section.items.firstOrNull { it.type == type && it.id == id } }
            TelevisionPosterRow(
                rowKey = "library-${keyed.lazyKey}",
                title = section.displayTitle,
                items = previews,
                focus = focus,
                startsPage = index == 0,
                onFocused = { spotlight = it.toSpotlight() },
                onOpen = { preview -> itemFor(preview.type, preview.id)?.let { actions.onLibraryPosterClick?.invoke(it) } },
                onLongPress = actions.onLibraryPosterLongClick?.let { longPress ->
                    { preview -> itemFor(preview.type, preview.id)?.let { longPress(it, section) } }
                },
            )
        }
    }
}
