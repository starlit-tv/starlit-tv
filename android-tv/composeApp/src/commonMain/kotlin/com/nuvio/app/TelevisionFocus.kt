package com.nuvio.app

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import com.nuvio.app.core.ui.requestFocusWhenPlaced

/** Decides where the remote starts on a root page, and where it returns to. */
@Stable
internal class TelevisionPageFocus(openedCard: String?) {
    /** The card that opened the current page. Back returns the remote to it. */
    var openedCard by mutableStateOf(openedCard)
        private set

    /** The page may place the remote only until the viewer moves it. */
    var viewerMoved by mutableStateOf(openedCard != null)
        private set

    /** How often a page was chosen from the menu. Choosing the open one again starts it over. */
    var starts by mutableIntStateOf(0)
        private set

    private val openedCardFocus = FocusRequester()
    private val contentStart = FocusRequester()

    fun modifierFor(card: String): Modifier =
        if (card == openedCard) Modifier.focusRequester(openedCardFocus) else Modifier

    /**
     * Where the remote enters a row it has not been in. A row redirects every request from outside,
     * the one that returns to the opened card included.
     */
    fun rowEntry(cards: List<String>, firstCard: FocusRequester): FocusRequester =
        if (openedCard in cards) openedCardFocus else firstCard

    /** For the control a page begins with. */
    val startModifier: Modifier = Modifier.focusRequester(contentStart)

    fun onOpened(card: String) {
        openedCard = card
        viewerMoved = true
    }

    fun onTabChosen() {
        openedCard = null
        viewerMoved = false
        starts++
    }

    fun onViewerMoved() {
        viewerMoved = true
    }

    suspend fun returnToOpenedCard(): Boolean = openedCard != null && openedCardFocus.requestFocusWhenPlaced()

    suspend fun startContent() {
        if (!viewerMoved) contentStart.requestFocusWhenPlaced()
    }

    companion object {
        val Saver = Saver<TelevisionPageFocus, String>(
            save = { it.openedCard.orEmpty() },
            restore = { TelevisionPageFocus(it.ifEmpty { null }) },
        )
    }
}

@Composable
internal fun rememberTelevisionPageFocus(): TelevisionPageFocus =
    rememberSaveable(saver = TelevisionPageFocus.Saver) { TelevisionPageFocus(openedCard = null) }

@Composable
internal fun TelevisionPageFocus.StartWhen(ready: Boolean) {
    LaunchedEffect(ready, starts) { if (ready) startContent() }
}

/**
 * Rows arrive one after another, and a list keeps the row it shows in place when another one appears above
 * it. Until the viewer moves, the page stays at its top with the remote on the [firstRow].
 */
@Composable
internal fun TelevisionPageFocus.StartAtFirstRow(firstRow: Any?, rows: LazyListState) {
    LaunchedEffect(firstRow, starts) {
        if (firstRow == null || viewerMoved) return@LaunchedEffect
        rows.scrollToItem(0)
        startContent()
    }
}
