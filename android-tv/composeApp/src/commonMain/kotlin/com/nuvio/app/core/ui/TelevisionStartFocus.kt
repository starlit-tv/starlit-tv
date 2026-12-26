package com.nuvio.app.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import com.nuvio.app.LocalTelevisionUi

/** [page] goes on the whole page and [target] on the control the remote starts on. */
@Stable
internal class TelevisionStartFocus(val page: Modifier, val target: Modifier)

private val DirectionKeys = setOf(Key.DirectionUp, Key.DirectionDown, Key.DirectionLeft, Key.DirectionRight)

/**
 * Starts the remote on the control a page exists for as soon as it is [ready], unless the viewer has
 * moved by then. Left alone, Android starts on the first control of the page, which is Back.
 */
@Composable
internal fun rememberTelevisionStartFocus(ready: Boolean): TelevisionStartFocus {
    val television = LocalTelevisionUi.current
    val requester = remember { FocusRequester() }
    var settled by remember { mutableStateOf(false) }
    LaunchedEffect(television, ready) {
        if (television && ready && !settled) settled = requester.requestFocusWhenPlaced()
    }
    return remember(television) {
        if (!television) return@remember TelevisionStartFocus(page = Modifier, target = Modifier)
        TelevisionStartFocus(
            page = Modifier.onPreviewKeyEvent { event ->
                if (event.type == KeyEventType.KeyDown && event.key in DirectionKeys) settled = true
                false
            },
            target = Modifier.focusRequester(requester),
        )
    }
}
