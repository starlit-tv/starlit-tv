package com.nuvio.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import coil3.compose.LocalPlatformContext
import coil3.compose.useExistingImageAsPlaceholder
import coil3.request.ImageRequest
import coil3.request.crossfade
import com.nuvio.app.core.ui.LocalScreenActive
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.features.details.MetaDetails
import com.nuvio.app.features.details.MetaDetailsRepository
import com.nuvio.app.features.home.MetaPreview
import kotlinx.coroutines.delay

/** Long enough to skip the titles the remote only passes on its way. */
private const val RestingDelayMs = 350L
private const val BackdropFadeMs = 320

/** The title the remote is on, as shown large above the rows. */
@Immutable
internal data class TelevisionSpotlight(
    val type: String,
    val id: String,
    val title: String,
    val logo: String? = null,
    val backdrop: String? = null,
    val rating: String? = null,
    val facts: List<String> = emptyList(),
    val description: String? = null,
)

internal fun MetaPreview.toSpotlight() = TelevisionSpotlight(
    type = type,
    id = id,
    title = name,
    logo = logo,
    backdrop = banner ?: landscapePoster,
    rating = imdbRating?.takeIf(String::isNotBlank),
    facts = listOfNotNull(releaseInfo, ageRating).filter(String::isNotBlank) + genres.take(3),
    description = description,
)

/** Catalogs often leave out the artwork and the plot. */
internal fun TelevisionSpotlight.completedBy(details: MetaDetails?): TelevisionSpotlight = if (details == null) this else copy(
    logo = logo ?: details.logo,
    backdrop = backdrop ?: details.background,
    rating = rating ?: details.imdbRating?.takeIf(String::isNotBlank),
    facts = facts.ifEmpty {
        listOfNotNull(details.releaseInfo, details.ageRating, details.runtime).filter(String::isNotBlank) + details.genres.take(3)
    },
    description = description?.takeIf(String::isNotBlank) ?: details.description,
)

/**
 * Fills in what the catalog left out once the remote rests on a title. The details page it may open next
 * needs the same reply, so it is there already.
 */
@Composable
internal fun rememberCompleteSpotlight(focused: TelevisionSpotlight?): TelevisionSpotlight? {
    var details by remember { mutableStateOf<MetaDetails?>(null) }
    val active = LocalScreenActive.current
    LaunchedEffect(focused?.type, focused?.id, active) {
        if (focused == null || !active || details?.belongsTo(focused) == true) return@LaunchedEffect
        delay(RestingDelayMs)
        details = MetaDetailsRepository.prefetch(focused.type, focused.id)
    }
    return remember(focused, details) { focused?.completedBy(details?.takeIf { it.belongsTo(focused) }) }
}

private fun MetaDetails.belongsTo(spotlight: TelevisionSpotlight) = id == spotlight.id && type == spotlight.type

/** Artwork in the upper right that fades into the page. */
@Composable
internal fun BoxScope.TelevisionBackdrop(image: String?) {
    val background = MaterialTheme.nuvio.colors.background
    var shown by remember { mutableStateOf(image) }
    LaunchedEffect(image) {
        // Decoding artwork for every title along the way would make the remote feel slow.
        if (shown != null) delay(RestingDelayMs)
        shown = image
    }
    val context = LocalPlatformContext.current
    val request = remember(context, shown) {
        ImageRequest.Builder(context)
            .data(shown)
            .crossfade(BackdropFadeMs)
            .useExistingImageAsPlaceholder(true)
            .build()
    }
    AsyncImage(
        model = request,
        contentDescription = null,
        contentScale = ContentScale.Crop,
        alignment = Alignment.TopCenter,
        modifier = Modifier
            .align(Alignment.TopEnd)
            .fillMaxWidth(0.74f)
            .aspectRatio(16f / 9f)
            .drawWithCache {
                val fromLeft = Brush.horizontalGradient(
                    0f to background,
                    0.18f to background.copy(alpha = 0.82f),
                    0.6f to background.copy(alpha = 0.12f),
                    1f to background.copy(alpha = 0.12f),
                )
                val fromBelow = Brush.verticalGradient(
                    0f to background.copy(alpha = 0.1f),
                    0.4f to Color.Transparent,
                    0.66f to background.copy(alpha = 0.78f),
                    0.92f to background,
                )
                onDrawWithContent {
                    drawContent()
                    drawRect(fromLeft)
                    drawRect(fromBelow)
                }
            },
    )
}

@Composable
internal fun TelevisionSpotlightText(spotlight: TelevisionSpotlight, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.nuvio.colors
    Column(modifier.widthIn(max = 470.dp), verticalArrangement = Arrangement.spacedBy(9.dp, Alignment.Bottom)) {
        SpotlightTitle(spotlight)
        if (spotlight.rating != null || spotlight.facts.isNotEmpty()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                spotlight.rating?.let { rating ->
                    Icon(Icons.Rounded.Star, contentDescription = null, tint = Color(0xFFF5C518), modifier = Modifier.size(16.dp))
                    Text(rating, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                Text(
                    text = (if (spotlight.rating != null) "  " else "") + spotlight.facts.joinToString("  •  "),
                    color = colors.textSecondary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        spotlight.description?.takeIf(String::isNotBlank)?.let { description ->
            Text(
                text = description,
                color = colors.textPrimary.copy(alpha = 0.78f),
                fontSize = 14.sp,
                lineHeight = 20.sp,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun SpotlightTitle(spotlight: TelevisionSpotlight) {
    // A logo that does not load must not leave the page without a title.
    var logoFailed by remember(spotlight.logo) { mutableStateOf(false) }
    if (!spotlight.logo.isNullOrBlank() && !logoFailed) {
        Box(Modifier.height(78.dp), contentAlignment = Alignment.BottomStart) {
            AsyncImage(
                model = spotlight.logo,
                contentDescription = spotlight.title,
                contentScale = ContentScale.Fit,
                alignment = Alignment.BottomStart,
                onError = { logoFailed = true },
                modifier = Modifier.height(78.dp).widthIn(max = 300.dp),
            )
        }
    } else {
        Text(
            text = spotlight.title,
            color = MaterialTheme.nuvio.colors.textPrimary,
            fontSize = 34.sp,
            lineHeight = 39.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
