package com.nuvio.app.core.ui

import android.view.View
import android.view.ViewTreeObserver
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalView
import com.nuvio.app.LocalTelevisionUi
import kotlinx.coroutines.channels.Channel

@Composable
internal actual fun Modifier.televisionFocusRing(): Modifier {
    if (!LocalTelevisionUi.current) return this
    val view = LocalView.current
    val tracker = remember(view) { FocusedBoundsTracker(view) }
    DisposableEffect(tracker) {
        tracker.start()
        onDispose(tracker::stop)
    }
    LaunchedEffect(tracker) { tracker.followKeyPresses() }
    return this
        .onPreviewKeyEvent {
            tracker.onKeyPress()
            false
        }
        .onGloballyPositioned { tracker.origin = it.positionInRoot() }
        .drawWithContent {
            drawContent()
            tracker.bounds?.let { drawTelevisionFocusRing(it.translate(-tracker.origin)) }
        }
}

/**
 * Follows the focused control of one window. Every drawn frame re-reads its bounds, which covers
 * scrolling and animation. Moving focus between two controls that draw no focus state produces no
 * frame at all, so each key press also samples a few frames of its own.
 */
private class FocusedBoundsTracker(private val view: View) :
    ViewTreeObserver.OnPreDrawListener,
    ViewTreeObserver.OnGlobalFocusChangeListener {
    var bounds by mutableStateOf<Rect?>(null)
        private set
    var origin by mutableStateOf(Offset.Zero)

    private val keyPresses = Channel<Unit>(Channel.CONFLATED)
    private val scratch = android.graphics.Rect()

    fun start() {
        view.viewTreeObserver.addOnPreDrawListener(this)
        view.viewTreeObserver.addOnGlobalFocusChangeListener(this)
        update()
    }

    fun stop() {
        view.viewTreeObserver.removeOnPreDrawListener(this)
        view.viewTreeObserver.removeOnGlobalFocusChangeListener(this)
    }

    fun onKeyPress() {
        keyPresses.trySend(Unit)
    }

    suspend fun followKeyPresses() {
        for (press in keyPresses) {
            repeat(FramesAfterKeyPress) {
                withFrameNanos { }
                update()
            }
        }
    }

    override fun onPreDraw(): Boolean {
        update()
        return true
    }

    override fun onGlobalFocusChanged(oldFocus: View?, newFocus: View?) = onKeyPress()

    private fun update() {
        bounds = focusedBounds()
    }

    private fun focusedBounds(): Rect? {
        if (!view.hasFocus() || !view.hasWindowFocus()) return null
        scratch.setEmpty()
        view.getFocusedRect(scratch)
        if (scratch.isEmpty) return null
        val focused = Rect(
            scratch.left.toFloat(), scratch.top.toFloat(), scratch.right.toFloat(), scratch.bottom.toFloat(),
        )
        return focused.takeUnless { isFocusBackdrop(it, Size(view.width.toFloat(), view.height.toFloat())) }
    }

    private companion object {
        const val FramesAfterKeyPress = 3
    }
}
