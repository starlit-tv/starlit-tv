package com.nuvio.app

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAddCheck
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.features.profiles.ActiveProfileMiniAvatar
import com.nuvio.app.features.profiles.AvatarRepository
import com.nuvio.app.features.profiles.ProfileRepository
import com.nuvio.app.features.settings.AppBrandWordmark
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.compose_nav_home
import nuvio.composeapp.generated.resources.compose_nav_library
import nuvio.composeapp.generated.resources.compose_nav_search
import nuvio.composeapp.generated.resources.compose_nav_settings
import nuvio.composeapp.generated.resources.tv_settings_switch_profile
import org.jetbrains.compose.resources.stringResource

internal val TvRailWidth = 76.dp
private val ExpandedRailWidth = 232.dp
private val RailItemHeight = 46.dp

/**
 * A strip of icons that opens to names while the remote is on it. It lies over the page, so the page
 * stays where it is.
 */
@Composable
internal fun TelevisionNavigationRail(
    tabs: List<AppScreenTab>,
    selectedTab: AppScreenTab,
    selectedTabFocus: FocusRequester,
    pageFocus: FocusRequester,
    onTabSelected: (AppScreenTab) -> Unit,
    onSwitchProfile: (() -> Unit)?,
) {
    val colors = MaterialTheme.nuvio.colors
    var expanded by remember { mutableStateOf(false) }
    // Focus search does not find the page by itself: the menu lies over it.
    val leadsToPage = Modifier.focusProperties { end = pageFocus }
    val width by animateDpAsState(if (expanded) ExpandedRailWidth else TvRailWidth, tween(180))
    val open by animateFloatAsState(if (expanded) 1f else 0f, tween(180))
    Box(Modifier.fillMaxHeight()) {
        val shade = remember(colors.background) {
            Brush.horizontalGradient(
                0f to colors.background,
                0.55f to colors.background.copy(alpha = 0.99f),
                1f to Color.Transparent,
            )
        }
        Box(
            Modifier.fillMaxHeight().width(ExpandedRailWidth * 1.9f)
                .graphicsLayer { alpha = open }
                .drawBehind { drawRect(shade) },
        )
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .width(width)
                .onFocusChanged { expanded = it.hasFocus }
                // Coming from the page, the remote lands on the page's own entry.
                .focusProperties { onEnter = { selectedTabFocus.requestFocus() } }
                .focusGroup()
                .padding(start = 14.dp, end = 14.dp, top = 26.dp, bottom = 22.dp),
        ) {
            Box(Modifier.height(34.dp).clipToBounds()) {
                AppBrandWordmark(
                    contentDescription = "Starlit TV",
                    modifier = Modifier.padding(start = 8.dp).height(30.dp).width(150.dp).graphicsLayer { alpha = open },
                )
            }
            Spacer(Modifier.weight(1f))
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                tabs.forEach { tab ->
                    val selected = selectedTab == tab ||
                        (tab == AppScreenTab.Library && selectedTab == AppScreenTab.WatchLater)
                    RailItem(
                        title = tab.railTitle(),
                        selected = selected,
                        expanded = expanded,
                        modifier = if (selected) leadsToPage.focusRequester(selectedTabFocus) else leadsToPage,
                        onClick = { onTabSelected(tab) },
                    ) { tint -> Icon(tab.railIcon(), contentDescription = null, tint = tint, modifier = Modifier.size(22.dp)) }
                }
            }
            Spacer(Modifier.weight(1f))
            if (onSwitchProfile != null) {
                val profile by ProfileRepository.state.collectAsStateWithLifecycle()
                val avatars by AvatarRepository.avatars.collectAsStateWithLifecycle()
                RailItem(
                    title = stringResource(Res.string.tv_settings_switch_profile),
                    modifier = leadsToPage,
                    selected = false,
                    expanded = expanded,
                    onClick = onSwitchProfile,
                ) { ActiveProfileMiniAvatar(profile.activeProfile, avatars, selected = false, size = 28) }
            }
        }
    }
}

@Composable
private fun RailItem(
    title: String,
    selected: Boolean,
    expanded: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: @Composable (tint: Color) -> Unit,
) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    val contentColor = when {
        focused -> colors.onAccent
        selected -> colors.textPrimary
        else -> colors.textSecondary
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(RailItemHeight)
            .onFocusChanged { focused = it.isFocused }
            .clip(RoundedCornerShape(14.dp))
            .background(
                when {
                    focused -> colors.accent
                    selected -> colors.textPrimary.copy(alpha = 0.12f)
                    else -> Color.Transparent
                },
            )
            .clickable(onClick = onClick)
            .semantics { if (!expanded) contentDescription = title }
            .wrapContentWidth(Alignment.Start, unbounded = true),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(width = 48.dp, height = RailItemHeight), contentAlignment = Alignment.Center) { icon(contentColor) }
        if (expanded) {
            Text(
                text = title,
                modifier = Modifier.width(140.dp),
                color = contentColor,
                fontSize = 15.sp,
                fontWeight = if (focused || selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun AppScreenTab.railTitle(): String = when (this) {
    AppScreenTab.Home -> stringResource(Res.string.compose_nav_home)
    AppScreenTab.Search -> stringResource(Res.string.compose_nav_search)
    AppScreenTab.Library -> stringResource(Res.string.compose_nav_library)
    AppScreenTab.MyAnimeList -> "MyAnimeList"
    else -> stringResource(Res.string.compose_nav_settings)
}

private fun AppScreenTab.railIcon(): ImageVector = when (this) {
    AppScreenTab.Home -> Icons.Rounded.Home
    AppScreenTab.Search -> Icons.Rounded.Search
    AppScreenTab.Library -> Icons.Rounded.VideoLibrary
    AppScreenTab.MyAnimeList -> Icons.AutoMirrored.Rounded.PlaylistAddCheck
    else -> Icons.Rounded.Settings
}
