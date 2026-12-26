package com.nuvio.app.core.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.gestures.BringIntoViewSpec
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import kotlin.math.abs

private const val TelevisionLayoutWidthDp = 960f
private const val SmallestTelevisionWidthDp = 640f
private const val NegligibleScaleDifference = 0.05f

/**
 * Television layouts are designed for the platform's standard 960dp width. Some boxes report a phone
 * or monitor density instead, which would leave the interface tiny or oversized across the room.
 */
internal fun televisionUiScaleForWindow(widthDp: Float): Float {
    // Anything narrower is a picture-in-picture window, not a television with an unusual density.
    if (widthDp < SmallestTelevisionWidthDp) return 1f
    val scale = widthDp / TelevisionLayoutWidthDp
    return if (abs(scale - 1f) <= NegligibleScaleDifference) 1f else scale
}

/**
 * Keeps the focused item about a third of the way into a list, with its neighbours and outline in view.
 * Compose does this by itself only on devices that declare themselves televisions, and many boxes do not.
 */
@OptIn(ExperimentalFoundationApi::class)
internal object TelevisionBringIntoViewSpec : BringIntoViewSpec {
    private const val RestingPosition = 0.3f

    override fun calculateScrollDistance(offset: Float, size: Float, containerSize: Float): Float {
        val restingOffset = containerSize * RestingPosition
        val fitsAfterRestingOffset = size <= containerSize - restingOffset
        val target = if (size <= containerSize && !fitsAfterRestingOffset) containerSize - size else restingOffset
        return offset - target
    }
}

/** Televisions crush near-black shades together, so raised surfaces sit further from the page. */
internal fun ThemeColorPalette.forTelevision(): ThemeColorPalette = copy(
    backgroundElevated = lerp(backgroundElevated, Color.White, 0.05f),
    backgroundCard = lerp(backgroundCard, Color.White, 0.09f),
)

/** Neutral text and outline shades. Television values are brighter: they are read from metres away. */
internal data class NeutralShades(
    val textSecondary: Color,
    val textMuted: Color,
    val border: Color,
    val borderStrong: Color,
)

internal fun neutralShades(television: Boolean): NeutralShades = if (television) {
    NeutralShades(
        textSecondary = Color(0xFFD3D9DE),
        textMuted = Color(0xFFB7BEC5),
        border = Color(0xFF4C5555),
        borderStrong = Color(0xFF6C7777),
    )
} else {
    NeutralShades(
        textSecondary = Color(0xFFB8BEC5),
        textMuted = Color(0xFF969CA3),
        border = Color(0xFF252A2A),
        borderStrong = Color(0xFF3A4040),
    )
}
