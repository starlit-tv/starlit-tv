package com.nuvio.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.core.ui.withDuplicateSafeLazyKeys
import com.nuvio.app.features.addons.AddonRepository
import com.nuvio.app.features.search.SearchHistoryRepository
import com.nuvio.app.features.search.SearchRepository
import kotlinx.coroutines.delay
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.compose_search_recent_searches
import nuvio.composeapp.generated.resources.tv_search_empty
import nuvio.composeapp.generated.resources.tv_search_hint
import nuvio.composeapp.generated.resources.tv_search_label
import nuvio.composeapp.generated.resources.tv_search_loading
import org.jetbrains.compose.resources.stringResource

private const val TypingPauseMs = 350L

@Composable
internal fun TelevisionSearch(actions: AppTabActions, focus: TelevisionPageFocus) {
    var query by rememberSaveable { mutableStateOf("") }
    val addons by AddonRepository.uiState.collectAsStateWithLifecycle()
    val results by SearchRepository.uiState.collectAsStateWithLifecycle()
    val recentSearches by remember {
        SearchHistoryRepository.ensureLoaded()
        SearchHistoryRepository.uiState
    }.collectAsStateWithLifecycle()
    LaunchedEffect(query, addons.addons) {
        if (query.isBlank()) {
            SearchRepository.clear()
        } else {
            delay(TypingPauseMs)
            SearchRepository.search(query, addons.addons)
        }
    }
    focus.StartWhen(true)
    val sections = remember(results.sections, query) {
        if (query.isBlank()) emptyList()
        else results.sections.filter { it.items.isNotEmpty() }.withDuplicateSafeLazyKeys { it.key }
    }
    var spotlight by remember(query) { mutableStateOf<TelevisionSpotlight?>(null) }
    val complete = rememberCompleteSpotlight(spotlight)

    Box(Modifier.fillMaxSize()) {
        TelevisionBackdrop(complete?.backdrop)
        Column(Modifier.fillMaxSize().padding(top = 34.dp)) {
            SearchField(
                query = query,
                onQueryChange = { query = it },
                modifier = focus.startModifier.padding(start = TvPageStart, end = TvPageEnd),
            )
            if (sections.isEmpty()) {
                Column(
                    Modifier.padding(start = TvPageStart, end = TvPageEnd, top = 26.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Text(
                        text = when {
                            query.isBlank() && recentSearches.isNotEmpty() -> stringResource(Res.string.compose_search_recent_searches)
                            query.isBlank() -> stringResource(Res.string.tv_search_hint)
                            results.isLoading -> stringResource(Res.string.tv_search_loading)
                            else -> stringResource(Res.string.tv_search_empty)
                        },
                        color = MaterialTheme.nuvio.colors.textSecondary,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                    )
                    if (query.isBlank()) RecentSearches(recentSearches, onChoose = { query = it })
                }
                if (results.isLoading && query.isNotBlank()) {
                    Box(Modifier.padding(top = 30.dp)) { TelevisionRowSkeleton() }
                }
            } else {
                Box(Modifier.height(132.dp).padding(start = TvPageStart)) {
                    complete?.let {
                        TelevisionSpotlightText(it.copy(description = null), Modifier.align(Alignment.BottomStart))
                    }
                }
                TelevisionRowList(Modifier.weight(1f).padding(top = 12.dp)) {
                    itemsIndexed(sections, key = { _, keyed -> "search-${keyed.lazyKey}" }) { _, keyed ->
                        TelevisionPosterRow(
                            rowKey = "search-${keyed.lazyKey}",
                            title = keyed.value.title,
                            items = keyed.value.items,
                            focus = focus,
                            startsPage = false,
                            onFocused = { spotlight = it.toSpotlight() },
                            onOpen = {
                                SearchHistoryRepository.recordSearch(query)
                                actions.onPosterClick?.invoke(it)
                            },
                            onLongPress = actions.onPosterLongClick,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SearchField(query: String, onQueryChange: (String) -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.nuvio.colors
    val focusManager = LocalFocusManager.current
    var typed by remember { mutableStateOf(TextFieldValue(query, TextRange(query.length))) }
    // A recent search replaces what was typed.
    val shown = if (typed.text == query) typed else TextFieldValue(query, TextRange(query.length))
    BasicTextField(
        value = shown,
        onValueChange = { changed ->
            typed = changed
            if (changed.text != query) onQueryChange(changed.text)
        },
        modifier = modifier.fillMaxWidth().onPreviewKeyEvent { event ->
            // The field moves its cursor with every arrow, also where the cursor has nowhere to go, and
            // lets go of the focus only for remotes that call themselves a D-pad.
            val direction = when (event.key) {
                Key.DirectionDown -> FocusDirection.Down
                Key.DirectionLeft -> FocusDirection.Left.takeIf { shown.selection == TextRange.Zero }
                else -> null
            }
            event.type == KeyEventType.KeyDown && direction != null && focusManager.moveFocus(direction)
        },
        singleLine = true,
        textStyle = LocalTextStyle.current.copy(color = colors.textPrimary, fontSize = 18.sp, fontWeight = FontWeight.Medium),
        cursorBrush = SolidColor(colors.accent),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        decorationBox = { field ->
            Row(
                Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(12.dp))
                    .background(colors.textPrimary.copy(alpha = 0.1f)).padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Icon(Icons.Rounded.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(22.dp))
                Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                    if (query.isEmpty()) {
                        Text(stringResource(Res.string.tv_search_label), color = colors.textMuted, fontSize = 18.sp, maxLines = 1)
                    }
                    field()
                }
            }
        },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RecentSearches(searches: List<String>, onChoose: (String) -> Unit) {
    val colors = MaterialTheme.nuvio.colors
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        searches.forEach { search ->
            Row(
                Modifier.height(42.dp).clip(RoundedCornerShape(12.dp))
                    .background(colors.textPrimary.copy(alpha = 0.1f))
                    .clickable { onChoose(search) }
                    .padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(Icons.Rounded.History, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp))
                Text(search, color = colors.textPrimary, fontSize = 15.sp, maxLines = 1)
            }
        }
    }
}
