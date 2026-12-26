package com.nuvio.app

import androidx.compose.foundation.background
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.focusRestorer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.core.ui.requestFocusWhenPlaced
import com.nuvio.app.features.myanimelist.MyAnimeListTabVisible

private val DirectionKeys = setOf(Key.DirectionUp, Key.DirectionDown, Key.DirectionLeft, Key.DirectionRight)

private class TowardsMenu(val key: Key, val direction: FocusDirection)

private val MenuOnTheLeft = TowardsMenu(Key.DirectionLeft, FocusDirection.Left)
private val MenuOnTheRight = TowardsMenu(Key.DirectionRight, FocusDirection.Right)

/**
 * The root pages of a television. The player, catalog and account implementations stay shared with the
 * rest of Starlit; only these pages are different.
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
    val focus = rememberTelevisionPageFocus()
    val selectedTabFocus = remember { FocusRequester() }
    val pageFocus = remember { FocusRequester() }
    val focusManager = LocalFocusManager.current
    val towardsMenu = if (LocalLayoutDirection.current == LayoutDirection.Ltr) MenuOnTheLeft else MenuOnTheRight
    val tabs = buildList {
        add(AppScreenTab.Home)
        add(AppScreenTab.Search)
        add(AppScreenTab.Library)
        if (MyAnimeListTabVisible()) add(AppScreenTab.MyAnimeList)
        add(AppScreenTab.Settings)
    }
    LaunchedEffect(rootRouteActive) {
        if (rootRouteActive && !focus.returnToOpenedCard()) selectedTabFocus.requestFocusWhenPlaced()
    }

    Box(
        Modifier.fillMaxSize()
            .background(MaterialTheme.nuvio.colors.background)
            .onPreviewKeyEvent { event ->
                if (event.type == KeyEventType.KeyDown && event.key in DirectionKeys) focus.onViewerMoved()
                false
            },
    ) {
        key(selectedTab) {
            // Back from the menu, the remote returns to where it was on the page.
            Box(
                Modifier.fillMaxSize()
                    // The menu lies over the page and changes its width, so where it is on the screen does not
                    // tell focus search that it is beside the page. What finds nothing further on ends up in it.
                    .onKeyEvent { event ->
                        event.type == KeyEventType.KeyDown && event.key == towardsMenu.key &&
                            (focusManager.moveFocus(towardsMenu.direction) || selectedTabFocus.requestFocus())
                    }
                    .focusRequester(pageFocus)
                    .focusRestorer()
                    .focusGroup(),
            ) {
                when (selectedTab) {
                    AppScreenTab.Home -> TelevisionHome(actions, loading = !initialHomeReady, focus = focus)
                    AppScreenTab.Search -> TelevisionSearch(actions, focus)
                    AppScreenTab.Library -> TelevisionLibrary(actions, focus)
                    AppScreenTab.Settings -> TelevisionSettingsTab(requests, state, actions, focus)
                    else -> AppTabHost(
                        selectedTab = selectedTab,
                        requests = requests,
                        state = state.copy(topChromePadding = 40.dp),
                        actions = actions,
                        modifier = Modifier.padding(start = TvRailWidth),
                    )
                }
            }
        }
        TelevisionNavigationRail(
            tabs = tabs,
            selectedTab = selectedTab,
            selectedTabFocus = selectedTabFocus,
            pageFocus = pageFocus,
            onTabSelected = { tab ->
                focus.onTabChosen()
                onTabSelected(tab)
            },
            onSwitchProfile = actions.onSwitchProfile,
        )
    }
}

@Composable
private fun TelevisionSettingsTab(
    requests: AppTabRequests,
    state: AppTabState,
    actions: AppTabActions,
    focus: TelevisionPageFocus,
) {
    var showAllSettings by rememberSaveable { mutableStateOf(false) }
    if (!showAllSettings) {
        TelevisionSettings(actions, focus, onAllSettings = { showAllSettings = true })
        return
    }
    Column(Modifier.fillMaxSize().padding(start = TvRailWidth)) {
        TelevisionSettingsReturn(onClick = { showAllSettings = false })
        AppTabHost(
            selectedTab = AppScreenTab.Settings,
            requests = requests,
            state = state.copy(topChromePadding = 16.dp),
            actions = actions,
            modifier = Modifier.weight(1f),
        )
    }
}
