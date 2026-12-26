package com.nuvio.app.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp

/**
 * Marks whatever the remote will activate next, on television only.
 *
 * Most screens were drawn for touch and give a focused control no visible state at all. Drawing the
 * ring above the content of a window covers every control in it. A dialog, sheet or menu is a window
 * of its own, so its shared container applies this modifier too.
 */
@Composable
internal expect fun Modifier.televisionFocusRing(): Modifier

/** A focus target this large is a backdrop, such as the player surface, and not a control to point at. */
private const val BackdropCoverage = 0.85f

internal fun isFocusBackdrop(focused: Rect, window: Size): Boolean =
    focused.width >= window.width * BackdropCoverage && focused.height >= window.height * BackdropCoverage

/** White with a dark edge on both sides stays visible on posters, white buttons and black pages alike. */
internal fun DrawScope.drawTelevisionFocusRing(focused: Rect) {
    val gap = 3.dp.toPx()
    val ring = 3.dp.toPx()
    val edge = 1.5.dp.toPx()
    val bounds = focused.inflate(gap + ring / 2)
    val radius = CornerRadius(minOf(bounds.minDimension / 2, 15.dp.toPx()))
    val topLeft = Offset(bounds.left, bounds.top)
    drawRoundRect(Color.Black.copy(alpha = 0.75f), topLeft, bounds.size, radius, Stroke(ring + 2 * edge))
    drawRoundRect(Color.White, topLeft, bounds.size, radius, Stroke(ring))
}
