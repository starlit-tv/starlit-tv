package com.nuvio.app

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.BringIntoViewSpec
import androidx.compose.foundation.gestures.LocalBringIntoViewSpec
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.focusRestorer
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.nuvio.app.core.ui.SkeletonBlock
import com.nuvio.app.core.ui.TelevisionBringIntoViewSpec
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.core.ui.withDuplicateSafeLazyKeys
import com.nuvio.app.features.home.MetaPreview
import com.nuvio.app.features.home.components.continueWatchingArtworkUrl
import com.nuvio.app.features.home.components.continueWatchingCardBadgeText
import com.nuvio.app.features.home.components.localizedContinueWatchingMetaLine
import com.nuvio.app.features.watchprogress.ContinueWatchingItem
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.home_view_all
import org.jetbrains.compose.resources.stringResource

internal val TvPageStart = TvRailWidth + 20.dp
internal val TvPageEnd = 40.dp
private val PosterWidth = 108.dp
private val PosterHeight = 162.dp
private val WideCardWidth = 226.dp
private val WideCardHeight = 127.dp
private val RowHeadingHeight = 34.dp
/** Room for a focused card to grow and for its outline. */
private val CardMargin = 12.dp
private val SpotlightHeight = 236.dp

/** Large artwork and facts for the title the remote is on, above rows that move past below it. */
@Composable
internal fun TelevisionBrowsePage(
    spotlight: TelevisionSpotlight?,
    listState: LazyListState = rememberLazyListState(),
    rows: LazyListScope.() -> Unit,
) {
    val complete = rememberCompleteSpotlight(spotlight)
    Box(Modifier.fillMaxSize()) {
        TelevisionBackdrop(complete?.backdrop)
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxWidth().height(SpotlightHeight).padding(start = TvPageStart, top = 28.dp)) {
                complete?.let { TelevisionSpotlightText(it, Modifier.align(Alignment.BottomStart)) }
            }
            Spacer(Modifier.height(14.dp))
            TelevisionRowList(Modifier.weight(1f), listState, rows)
        }
    }
}

/** Rows that stop with their heading at the top edge, whichever card is focused. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun TelevisionRowList(
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState(),
    rows: LazyListScope.() -> Unit,
) {
    val headingPx = with(LocalDensity.current) { (RowHeadingHeight + CardMargin).toPx() }
    val stopAtHeading = remember(headingPx) {
        object : BringIntoViewSpec {
            override fun calculateScrollDistance(offset: Float, size: Float, containerSize: Float) = offset - headingPx
        }
    }
    CompositionLocalProvider(LocalBringIntoViewSpec provides stopAtHeading) {
        LazyColumn(
            modifier = modifier.fillMaxWidth(),
            state = listState,
            contentPadding = PaddingValues(bottom = 120.dp),
            content = rows,
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun <T> TelevisionCardRow(
    rowKey: String,
    title: String,
    items: List<T>,
    itemKey: (T) -> String,
    focus: TelevisionPageFocus,
    startsPage: Boolean,
    trailing: (@Composable () -> Unit)? = null,
    card: @Composable (item: T, cardKey: String, modifier: Modifier) -> Unit,
) {
    if (items.isEmpty()) return
    // Add-ons and tracking lists can repeat a title, and a repeated key ends the app.
    val keyedItems = remember(items) { items.withDuplicateSafeLazyKeys(itemKey) }
    val cardKeys = remember(keyedItems, rowKey) { keyedItems.map { "$rowKey/${it.lazyKey}" } + rowEndKey(rowKey) }
    val firstCard = remember { FocusRequester() }
    Column {
        Text(
            text = title,
            modifier = Modifier.height(RowHeadingHeight).padding(start = TvPageStart, top = 4.dp),
            color = MaterialTheme.nuvio.colors.textPrimary,
            fontSize = 18.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
        )
        CompositionLocalProvider(LocalBringIntoViewSpec provides TelevisionBringIntoViewSpec) {
            LazyRow(
                modifier = Modifier.fillMaxWidth().focusRestorer(focus.rowEntry(cardKeys, firstCard)),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                contentPadding = PaddingValues(start = TvPageStart, end = TvPageEnd, top = CardMargin, bottom = CardMargin),
            ) {
                itemsIndexed(keyedItems, key = { _, keyed -> keyed.lazyKey }) { index, keyed ->
                    val cardKey = cardKeys[index]
                    val start = when {
                        index > 0 -> Modifier
                        startsPage -> Modifier.focusRequester(firstCard).then(focus.startModifier)
                        else -> Modifier.focusRequester(firstCard)
                    }
                    card(keyed.value, cardKey, start.then(focus.modifierFor(cardKey)))
                }
                if (trailing != null) item(key = "row-end") { trailing() }
            }
        }
    }
}

private fun rowEndKey(rowKey: String) = "$rowKey/all"

@Composable
internal fun TelevisionPosterRow(
    rowKey: String,
    title: String,
    items: List<MetaPreview>,
    focus: TelevisionPageFocus,
    startsPage: Boolean,
    onFocused: (MetaPreview) -> Unit,
    onOpen: (MetaPreview) -> Unit,
    onLongPress: ((MetaPreview) -> Unit)? = null,
    onShowAll: (() -> Unit)? = null,
) {
    TelevisionCardRow(
        rowKey = rowKey,
        title = title,
        items = items,
        itemKey = { "${it.type}:${it.id}" },
        focus = focus,
        startsPage = startsPage,
        trailing = onShowAll?.let { showAll ->
            {
                val cardKey = rowEndKey(rowKey)
                ShowAllCard(focus.modifierFor(cardKey)) {
                    focus.onOpened(cardKey)
                    showAll()
                }
            }
        },
    ) { item, cardKey, modifier ->
        PosterCard(
            title = item.name,
            image = item.poster,
            modifier = modifier,
            onFocused = { onFocused(item) },
            onOpen = {
                focus.onOpened(cardKey)
                onOpen(item)
            },
            onLongPress = onLongPress?.let { { it(item) } },
        )
    }
}

@Composable
internal fun TelevisionContinueRow(
    rowKey: String,
    title: String,
    items: List<ContinueWatchingItem>,
    useEpisodeThumbnails: Boolean,
    focus: TelevisionPageFocus,
    startsPage: Boolean,
    onFocused: (TelevisionSpotlight) -> Unit,
    onOpen: (ContinueWatchingItem) -> Unit,
    onLongPress: ((ContinueWatchingItem) -> Unit)?,
) {
    TelevisionCardRow(
        rowKey = rowKey,
        title = title,
        items = items,
        itemKey = { "${it.parentMetaId}:${it.seasonNumber}:${it.episodeNumber}" },
        focus = focus,
        startsPage = startsPage,
    ) { item, cardKey, modifier ->
        val episode = localizedContinueWatchingMetaLine(item)
        val status = continueWatchingCardBadgeText(item, airDateText = null)
        ContinueCard(
            item = item,
            image = item.continueWatchingArtworkUrl(useEpisodeThumbnails) ?: item.background ?: item.poster,
            episode = episode,
            status = status,
            modifier = modifier,
            onFocused = { onFocused(item.toSpotlight(episode, status)) },
            onOpen = {
                focus.onOpened(cardKey)
                onOpen(item)
            },
            onLongPress = onLongPress?.let { { it(item) } },
        )
    }
}

private fun ContinueWatchingItem.toSpotlight(episode: String, status: String) = TelevisionSpotlight(
    type = parentMetaType,
    id = parentMetaId,
    title = title,
    logo = logo,
    backdrop = background,
    facts = listOfNotNull(episode, episodeTitle?.takeIf { seasonNumber != null }, status).filter(String::isNotBlank),
    description = pauseDescription,
)

/** What every card has in common: it grows a little under the remote and answers to OK. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TelevisionCard(
    title: String,
    width: Dp,
    height: Dp,
    modifier: Modifier,
    onFocused: () -> Unit,
    onOpen: () -> Unit,
    onLongPress: (() -> Unit)?,
    content: @Composable BoxScope.(focused: Boolean) -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(if (focused) 1.07f else 1f, tween(130))
    Box(
        modifier = modifier
            .size(width, height)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .onFocusChanged {
                focused = it.isFocused
                if (it.isFocused) onFocused()
            }
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.nuvio.colors.surfaceCard)
            .combinedClickable(onClick = onOpen, onLongClick = onLongPress)
            .semantics { contentDescription = title },
    ) { content(focused) }
}

@Composable
private fun PosterCard(
    title: String,
    image: String?,
    onFocused: () -> Unit,
    onOpen: () -> Unit,
    onLongPress: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    TelevisionCard(title, PosterWidth, PosterHeight, modifier, onFocused, onOpen, onLongPress) {
        var hasImage by remember(image) { mutableStateOf(!image.isNullOrBlank()) }
        if (hasImage) {
            AsyncImage(
                model = image,
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop,
                onError = { hasImage = false },
            )
        } else {
            Text(
                text = title,
                modifier = Modifier.align(Alignment.Center).padding(10.dp),
                color = MaterialTheme.nuvio.colors.textSecondary,
                fontSize = 14.sp,
                lineHeight = 18.sp,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
                maxLines = 5,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

private val ContinueCardShade = Brush.verticalGradient(
    0.25f to Color.Transparent,
    1f to Color.Black.copy(alpha = 0.86f),
)

@Composable
private fun ContinueCard(
    item: ContinueWatchingItem,
    image: String?,
    episode: String,
    status: String,
    onFocused: () -> Unit,
    onOpen: () -> Unit,
    onLongPress: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.nuvio.colors
    TelevisionCard("${item.title}, $episode, $status", WideCardWidth, WideCardHeight, modifier, onFocused, onOpen, onLongPress) {
        AsyncImage(
            model = image,
            contentDescription = null,
            modifier = Modifier.fillMaxSize().drawWithContent {
                drawContent()
                drawRect(ContinueCardShade)
            },
            contentScale = ContentScale.Crop,
        )
        Column(Modifier.align(Alignment.BottomStart).padding(start = 12.dp, end = 12.dp, bottom = 12.dp)) {
            Text(item.title, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = episode,
                    modifier = Modifier.weight(1f),
                    color = Color.White.copy(alpha = 0.78f),
                    fontSize = 12.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(status, color = Color.White.copy(alpha = 0.78f), fontSize = 12.sp, maxLines = 1)
            }
            if (item.progressFraction > 0f) {
                Box(
                    Modifier.padding(top = 7.dp).fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp))
                        .background(Color.White.copy(alpha = 0.28f)),
                ) {
                    Box(
                        Modifier.fillMaxWidth(item.progressFraction.coerceIn(0f, 1f)).fillMaxHeight()
                            .clip(RoundedCornerShape(2.dp)).background(colors.accent),
                    )
                }
            }
        }
    }
}

@Composable
private fun ShowAllCard(modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val colors = MaterialTheme.nuvio.colors
    val label = stringResource(Res.string.home_view_all)
    TelevisionCard(label, PosterWidth, PosterHeight, modifier, onFocused = {}, onOpen = onOpen, onLongPress = null) {
        Column(
            Modifier.align(Alignment.Center),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null, tint = colors.textPrimary, modifier = Modifier.size(26.dp))
            Text(label, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** Stands in for the first rows until they arrive. */
@Composable
internal fun TelevisionRowSkeleton() {
    Column(Modifier.padding(start = TvPageStart)) {
        SkeletonBlock(width = 150.dp, height = 16.dp)
        Row(Modifier.padding(top = 22.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            repeat(6) { SkeletonBlock(modifier = Modifier.width(PosterWidth), height = PosterHeight, cornerRadius = 12.dp) }
        }
    }
}
