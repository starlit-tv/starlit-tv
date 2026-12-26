package com.nuvio.app

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAddCheck
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.core.ui.requestFocusWhenPlaced
import com.nuvio.app.core.ui.withDuplicateSafeLazyKeys
import com.nuvio.app.features.addons.AddonRepository
import com.nuvio.app.features.home.HomeCatalogSection
import com.nuvio.app.features.home.HomeRepository
import com.nuvio.app.features.home.MetaPreview
import com.nuvio.app.features.library.LibraryRepository
import com.nuvio.app.features.library.LibrarySection
import com.nuvio.app.features.library.toMetaPreview
import com.nuvio.app.features.myanimelist.MyAnimeListTabVisible
import com.nuvio.app.features.search.SearchRepository
import com.nuvio.app.features.settings.AppBrandWordmark
import kotlinx.coroutines.delay
import nuvio.composeapp.generated.resources.*
import org.jetbrains.compose.resources.stringResource

private val TvNavigationWidth = 212.dp
private val TvPagePadding = 48.dp
private val TvPosterWidth = 168.dp

/**
 * Leanback-style navigation with obvious D-pad focus. The player, catalog and account
 * implementations stay shared with the rest of Starlit; only the root UI is different.
 */
@Composable
internal fun TelevisionTabsDestination(
    selectedTab: AppScreenTab,
    initialHomeReady: Boolean,
    rootRouteActive: Boolean,
    requests: AppTabRequests,
    state: AppTabState,
    actions: AppTabActions,
    onTabSelected: (AppScreenTab) -> Unit,
) {
    val tokens = MaterialTheme.nuvio
    val selectedTabFocus = remember { FocusRequester() }
    // The card that opened the current page. Back returns the remote to it instead of to the menu.
    var openedCard by rememberSaveable { mutableStateOf<String?>(null) }
    val openedCardFocus = remember { FocusRequester() }
    val cardFocus = remember(openedCardFocus) {
        TelevisionCardFocus(
            modifierFor = { card -> if (card == openedCard) Modifier.focusRequester(openedCardFocus) else Modifier },
            onOpened = { card -> openedCard = card },
        )
    }
    val tabs = buildList {
        add(AppScreenTab.Home)
        add(AppScreenTab.Search)
        add(AppScreenTab.Library)
        if (MyAnimeListTabVisible()) add(AppScreenTab.MyAnimeList)
        add(AppScreenTab.Settings)
    }
    LaunchedEffect(rootRouteActive) {
        if (!rootRouteActive) return@LaunchedEffect
        if (openedCard != null && openedCardFocus.requestFocusWhenPlaced()) return@LaunchedEffect
        selectedTabFocus.requestFocusWhenPlaced()
    }

    Row(Modifier.fillMaxSize().background(tokens.colors.background)) {
        Column(
            modifier = Modifier
                .width(TvNavigationWidth)
                .fillMaxHeight()
                .background(tokens.colors.background)
                .padding(start = 26.dp, end = 12.dp, top = 48.dp, bottom = 28.dp),
        ) {
            AppBrandWordmark(
                contentDescription = "Starlit TV",
                modifier = Modifier.fillMaxWidth().height(42.dp),
            )
            Spacer(Modifier.height(58.dp))
            tabs.forEach { tab ->
                val selected = selectedTab == tab || (tab == AppScreenTab.Library && selectedTab == AppScreenTab.WatchLater)
                TelevisionNavigationItem(
                    title = when (tab) {
                        AppScreenTab.Home -> stringResource(Res.string.compose_nav_home)
                        AppScreenTab.Search -> stringResource(Res.string.compose_nav_search)
                        AppScreenTab.Library -> stringResource(Res.string.compose_nav_library)
                        AppScreenTab.MyAnimeList -> "MyAnimeList"
                        else -> stringResource(Res.string.compose_nav_settings)
                    },
                    selected = selected,
                    icon = { tint ->
                        Icon(
                            imageVector = when (tab) {
                                AppScreenTab.Home -> Icons.Default.Home
                                AppScreenTab.Search -> Icons.Default.Search
                                AppScreenTab.Library -> Icons.Default.VideoLibrary
                                AppScreenTab.MyAnimeList -> Icons.AutoMirrored.Filled.PlaylistAddCheck
                                else -> Icons.Default.Settings
                            },
                            contentDescription = null,
                            tint = tint,
                            modifier = Modifier.size(24.dp),
                        )
                    },
                    modifier = if (selected) Modifier.focusRequester(selectedTabFocus) else Modifier,
                    onClick = {
                        openedCard = null
                        onTabSelected(tab)
                    },
                )
                Spacer(Modifier.height(8.dp))
            }
            Spacer(Modifier.weight(1f))
            Text(
                text = "Starlit TV",
                color = tokens.colors.textMuted,
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(start = 16.dp),
            )
        }

        Box(Modifier.weight(1f).fillMaxHeight()) {
            when (selectedTab) {
                AppScreenTab.Home -> TelevisionHome(
                    actions = actions,
                    loading = !initialHomeReady,
                    cardFocus = cardFocus,
                )
                AppScreenTab.Search -> TelevisionSearch(actions.onPosterClick, cardFocus)
                AppScreenTab.Library -> TelevisionLibrary(actions.onLibraryPosterClick, cardFocus)
                AppScreenTab.Settings -> {
                    var showAllSettings by rememberSaveable { mutableStateOf(false) }
                    if (showAllSettings) {
                        Column(Modifier.fillMaxSize()) {
                            TelevisionSettingsAction(
                                stringResource(Res.string.tv_quick_settings_back),
                                stringResource(Res.string.tv_quick_settings_return_desc),
                                onClick = { showAllSettings = false },
                            )
                            AppTabHost(
                                selectedTab = AppScreenTab.Settings,
                                requests = requests,
                                state = state.copy(topChromePadding = 24.dp),
                                actions = actions,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    } else {
                        TelevisionSettings(actions, onAllSettings = { showAllSettings = true })
                    }
                }
                else -> AppTabHost(
                    selectedTab = selectedTab,
                    requests = requests,
                    state = state.copy(topChromePadding = TvPagePadding),
                    actions = actions,
                )
            }
        }
    }
}

/** Remembers which card was opened, so focus can return to it when its page closes. */
private class TelevisionCardFocus(
    val modifierFor: (String) -> Modifier,
    val onOpened: (String) -> Unit,
)

@Composable
private fun TelevisionNavigationItem(
    title: String,
    selected: Boolean,
    icon: @Composable (tint: Color) -> Unit,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    val contentColor = if (focused) colors.onAccent else colors.textPrimary
    Surface(
        onClick = onClick,
        modifier = modifier.fillMaxWidth().height(58.dp).onFocusChanged { focused = it.isFocused },
        shape = RoundedCornerShape(12.dp),
        color = when {
            focused -> colors.accent
            selected -> colors.accent.copy(alpha = .18f)
            else -> Color.Transparent
        },
        border = if (selected && !focused) BorderStroke(1.dp, colors.accent.copy(alpha = .6f)) else null,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            icon(contentColor)
            Text(
                text = title,
                fontSize = 16.sp,
                fontWeight = if (focused || selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                color = contentColor,
            )
        }
    }
}

@Composable
private fun TelevisionHome(actions: AppTabActions, loading: Boolean, cardFocus: TelevisionCardFocus) {
    val state by HomeRepository.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(state.isLoading, state.sections, state.errorMessage) {
        if (!state.isLoading) actions.onInitialHomeContentRendered()
    }
    val hero = state.heroItems.firstOrNull() ?: state.sections.firstOrNull()?.items?.firstOrNull()
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = TvPagePadding, end = TvPagePadding, top = 38.dp, bottom = 80.dp),
        verticalArrangement = Arrangement.spacedBy(32.dp),
    ) {
        item(key = "home-heading") {
            Text(
                text = stringResource(Res.string.compose_nav_home),
                color = MaterialTheme.nuvio.colors.textPrimary,
                fontSize = 32.sp,
                fontWeight = FontWeight.Bold,
            )
        }
        if (hero != null) {
            item(key = "featured") {
                TelevisionHero(
                    item = hero,
                    modifier = cardFocus.modifierFor("featured"),
                    onOpen = {
                        cardFocus.onOpened("featured")
                        actions.onPosterClick?.invoke(hero)
                    },
                )
            }
        }
        if (state.sections.isEmpty()) {
            item(key = "home-status") {
                TelevisionStatus(
                    text = when {
                        state.isLoading || loading -> stringResource(Res.string.tv_catalog_loading)
                        state.errorMessage != null -> stringResource(Res.string.tv_catalog_error)
                        else -> stringResource(Res.string.tv_catalog_empty)
                    },
                )
            }
        }
        items(state.sections, key = { "catalog-${it.key}" }) { section ->
            TelevisionMediaRow(section.key, section.title, section.items, cardFocus, onOpen = { actions.onPosterClick?.invoke(it) })
        }
    }
}

@Composable
private fun TelevisionHero(item: MetaPreview, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    Surface(
        onClick = onOpen,
        modifier = modifier.fillMaxWidth().height(278.dp).onFocusChanged { focused = it.isFocused },
        shape = RoundedCornerShape(18.dp),
        color = colors.background,
    ) {
        Box(Modifier.fillMaxSize()) {
            val backdrop = item.banner ?: item.landscapePoster ?: item.poster
            AsyncImage(
                model = backdrop,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            Box(
                Modifier.fillMaxSize().background(
                    Brush.horizontalGradient(
                        listOf(colors.background, colors.background.copy(alpha = .83f), Color.Transparent),
                    ),
                ),
            )
            Column(
                modifier = Modifier.align(Alignment.CenterStart).padding(28.dp).fillMaxWidth(.68f),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = item.name,
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                val subtitle = listOfNotNull(item.releaseInfo, item.imdbRating?.let { "IMDb $it" }).joinToString("  •  ")
                if (subtitle.isNotBlank()) Text(subtitle, color = Color.White.copy(alpha = .82f), fontSize = 15.sp)
                item.description?.let { description ->
                    Text(
                        text = description,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                        color = Color.White.copy(alpha = .86f),
                        fontSize = 16.sp,
                    )
                }
                Text(
                    stringResource(Res.string.tv_view_details),
                    color = if (focused) Color.Black else Color.White,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .background(
                            if (focused) Color.White else Color.White.copy(alpha = .16f),
                            RoundedCornerShape(10.dp),
                        )
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun TelevisionMediaRow(
    rowKey: String,
    title: String,
    items: List<MetaPreview>,
    cardFocus: TelevisionCardFocus,
    onOpen: (MetaPreview) -> Unit,
) {
    if (items.isEmpty()) return
    // Add-ons and tracking lists can repeat a title, and a repeated key ends the app.
    val keyedItems = remember(items) { items.withDuplicateSafeLazyKeys { "${it.type}:${it.id}" } }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(
            text = title,
            color = MaterialTheme.nuvio.colors.textPrimary,
            fontSize = 23.sp,
            fontWeight = FontWeight.SemiBold,
        )
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(18.dp),
            // Space for a focused poster to grow and for its ring.
            contentPadding = PaddingValues(start = 8.dp, end = 32.dp, top = 10.dp, bottom = 12.dp),
        ) {
            items(keyedItems, key = { it.lazyKey }) { keyed ->
                val card = "$rowKey/${keyed.lazyKey}"
                TelevisionPoster(
                    item = keyed.value,
                    modifier = cardFocus.modifierFor(card),
                    onOpen = {
                        cardFocus.onOpened(card)
                        onOpen(keyed.value)
                    },
                )
            }
        }
    }
}

@Composable
private fun TelevisionPoster(item: MetaPreview, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(if (focused) 1.05f else 1f, tween(120))
    Surface(
        onClick = onOpen,
        modifier = modifier
            .width(TvPosterWidth)
            .height(274.dp)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .onFocusChanged { focused = it.isFocused },
        shape = RoundedCornerShape(12.dp),
        color = if (focused) colors.surfaceCard else colors.background,
        border = BorderStroke(1.dp, colors.textPrimary.copy(alpha = .18f)),
    ) {
        Column {
            Box(Modifier.fillMaxWidth().height(224.dp).clip(RoundedCornerShape(topStart = 11.dp, topEnd = 11.dp))) {
                if (item.poster != null) {
                    AsyncImage(
                        model = item.poster,
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                    )
                } else {
                    Box(Modifier.fillMaxSize().background(colors.accent.copy(alpha = .10f)))
                }
            }
            Text(
                text = item.name,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                fontSize = 14.sp,
                fontWeight = if (focused) FontWeight.SemiBold else FontWeight.Normal,
                color = colors.textPrimary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun TelevisionLibrary(
    onOpen: ((com.nuvio.app.features.library.LibraryItem) -> Unit)?,
    cardFocus: TelevisionCardFocus,
) {
    val state by LibraryRepository.uiState.collectAsStateWithLifecycle()
    val libraryTitle = stringResource(Res.string.tv_library_all)
    val sections = state.sections.ifEmpty {
        if (state.items.isEmpty()) emptyList() else listOf(LibrarySection("all", libraryTitle, state.items))
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = TvPagePadding, end = TvPagePadding, top = 38.dp, bottom = 80.dp),
        verticalArrangement = Arrangement.spacedBy(32.dp),
    ) {
        item {
            Text(stringResource(Res.string.compose_nav_library), fontSize = 32.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.nuvio.colors.textPrimary)
        }
        if (sections.isEmpty()) {
            item { TelevisionStatus(if (state.isLoading) stringResource(Res.string.tv_library_loading) else stringResource(Res.string.tv_library_empty)) }
        }
        items(sections.withDuplicateSafeLazyKeys { it.type }, key = { "library-${it.lazyKey}" }) { keyed ->
            val section = keyed.value
            val metadata = section.items.map { it.toMetaPreview() }
            val libraryByKey = section.items.associateBy { "${it.type}:${it.id}" }
            TelevisionMediaRow("library-${keyed.lazyKey}", section.displayTitle, metadata, cardFocus) { preview ->
                libraryByKey["${preview.type}:${preview.id}"]?.let { onOpen?.invoke(it) }
            }
        }
    }
}

@Composable
private fun TelevisionSearch(onOpen: ((MetaPreview) -> Unit)?, cardFocus: TelevisionCardFocus) {
    var query by rememberSaveable { mutableStateOf("") }
    val addons by AddonRepository.uiState.collectAsStateWithLifecycle()
    val results by SearchRepository.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(query, addons.addons) {
        if (query.isBlank()) {
            SearchRepository.clear()
        } else {
            delay(350)
            SearchRepository.search(query, addons.addons)
        }
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = TvPagePadding, end = TvPagePadding, top = 38.dp, bottom = 80.dp),
        verticalArrangement = Arrangement.spacedBy(28.dp),
    ) {
        item { Text(stringResource(Res.string.compose_nav_search), fontSize = 32.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.nuvio.colors.textPrimary) }
        item {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                singleLine = true,
                label = { Text(stringResource(Res.string.tv_search_label)) },
                modifier = Modifier.fillMaxWidth(.92f),
            )
        }
        if (query.isBlank()) {
            item { TelevisionStatus(stringResource(Res.string.tv_search_hint)) }
        } else if (results.sections.isEmpty()) {
            item { TelevisionStatus(if (results.isLoading) stringResource(Res.string.tv_search_loading) else stringResource(Res.string.tv_search_empty)) }
        }
        items(results.sections.withDuplicateSafeLazyKeys { it.key }, key = { "search-${it.lazyKey}" }) { keyed ->
            val section = keyed.value
            TelevisionMediaRow("search-${keyed.lazyKey}", section.title, section.items, cardFocus, onOpen = { onOpen?.invoke(it) })
        }
    }
}

@Composable
private fun TelevisionSettings(actions: AppTabActions, onAllSettings: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .padding(start = TvPagePadding, end = TvPagePadding, top = 38.dp, bottom = 60.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Text(stringResource(Res.string.compose_nav_settings), fontSize = 32.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.nuvio.colors.textPrimary)
        Spacer(Modifier.height(8.dp))
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_account), stringResource(Res.string.tv_settings_account_desc), actions.onAccountSettingsClick)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_addons), stringResource(Res.string.tv_settings_addons_desc), actions.onAddonsSettingsClick)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_switch_profile), stringResource(Res.string.tv_settings_switch_profile_desc), { actions.onSwitchProfile?.invoke() })
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_details), stringResource(Res.string.tv_settings_details_desc), actions.onMetaScreenSettingsClick)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_continue_watching), stringResource(Res.string.tv_settings_continue_watching_desc), actions.onContinueWatchingSettingsClick)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_downloads), stringResource(Res.string.tv_settings_downloads_desc), actions.onDownloadsClick)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_all), stringResource(Res.string.tv_settings_all_desc), onAllSettings)
        TelevisionSettingsAction(stringResource(Res.string.tv_settings_licenses), stringResource(Res.string.tv_settings_licenses_desc), actions.onLicensesAttributionsSettingsClick)
    }
}

@Composable
private fun TelevisionSettingsAction(title: String, subtitle: String, onClick: () -> Unit) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused },
        shape = RoundedCornerShape(12.dp),
        color = if (focused) colors.accent.copy(alpha = .30f) else colors.textPrimary.copy(alpha = .10f),
    ) {
        Column(Modifier.padding(horizontal = 24.dp, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(title, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = colors.textPrimary)
            Text(subtitle, fontSize = 15.sp, color = colors.textSecondary)
        }
    }
}

@Composable
private fun TelevisionStatus(text: String) {
    Text(text, fontSize = 18.sp, color = MaterialTheme.nuvio.colors.textSecondary, modifier = Modifier.padding(vertical = 18.dp))
}
