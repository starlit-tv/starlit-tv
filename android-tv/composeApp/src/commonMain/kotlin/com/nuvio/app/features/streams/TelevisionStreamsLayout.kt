package com.nuvio.app.features.streams

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nuvio.app.core.ui.NuvioAsyncImage as AsyncImage
import com.nuvio.app.core.ui.nuvio
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.compose_player_episode_code_full
import org.jetbrains.compose.resources.stringResource

/**
 * What is about to play on the left, its sources on the right. The page darkens towards the list with a
 * plain gradient: blurring the artwork behind it costs a television more than the rest of the page.
 */
@Composable
internal fun TelevisionStreamsLayout(
    title: String,
    logo: String?,
    backdrop: String?,
    seasonNumber: Int?,
    episodeNumber: Int?,
    episodeTitle: String?,
    modifier: Modifier = Modifier,
    sources: @Composable (Modifier) -> Unit,
) {
    val background = MaterialTheme.nuvio.colors.background
    Box(modifier.fillMaxSize()) {
        if (backdrop != null) {
            AsyncImage(
                model = backdrop,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().drawWithCache {
                    val towardsSources = Brush.horizontalGradient(
                        0f to background.copy(alpha = 0.45f),
                        0.3f to background.copy(alpha = 0.62f),
                        0.48f to background.copy(alpha = 0.93f),
                        1f to background.copy(alpha = 0.97f),
                    )
                    val towardsTitle = Brush.verticalGradient(
                        0.35f to background.copy(alpha = 0f),
                        1f to background.copy(alpha = 0.85f),
                    )
                    onDrawWithContent {
                        drawContent()
                        drawRect(towardsSources)
                        drawRect(towardsTitle)
                    }
                },
            )
        }
        Row(Modifier.fillMaxSize().padding(start = 48.dp, end = 32.dp)) {
            Column(
                modifier = Modifier.width(320.dp).fillMaxHeight().padding(bottom = 48.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.Bottom),
            ) {
                TelevisionPlayingTitle(title, logo)
                if (seasonNumber != null && episodeNumber != null) {
                    Text(
                        text = listOfNotNull(
                            stringResource(Res.string.compose_player_episode_code_full, seasonNumber, episodeNumber),
                            episodeTitle?.takeIf(String::isNotBlank),
                        ).joinToString("  •  "),
                        color = MaterialTheme.nuvio.colors.textSecondary,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            sources(Modifier.weight(1f).fillMaxHeight().padding(start = 36.dp, top = 24.dp))
        }
    }
}

@Composable
private fun TelevisionPlayingTitle(title: String, logo: String?) {
    // A logo that does not load must not leave the page without a title.
    var logoFailed by remember(logo) { mutableStateOf(false) }
    if (!logo.isNullOrBlank() && !logoFailed) {
        AsyncImage(
            model = logo,
            contentDescription = title,
            contentScale = ContentScale.Fit,
            alignment = Alignment.BottomStart,
            onError = { logoFailed = true },
            modifier = Modifier.fillMaxWidth(0.9f).height(84.dp),
        )
    } else {
        Text(
            text = title,
            color = MaterialTheme.nuvio.colors.textPrimary,
            fontSize = 32.sp,
            lineHeight = 38.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 3,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
