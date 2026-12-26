package com.nuvio.app.core.ui

import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.focus.FocusRequester

private const val FramesToWait = 20

/**
 * Focuses the control this is attached to. Focus can only move to a control that has been placed,
 * which screens and lists do some frames after they compose.
 */
internal suspend fun FocusRequester.requestFocusWhenPlaced(): Boolean {
    repeat(FramesToWait) {
        if (runCatching { requestFocus() }.getOrDefault(false)) return true
        withFrameNanos { }
    }
    return false
}
