package com.nuvio.app.core.ui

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
