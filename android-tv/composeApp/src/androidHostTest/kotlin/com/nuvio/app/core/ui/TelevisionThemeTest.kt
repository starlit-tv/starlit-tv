package com.nuvio.app.core.ui

import kotlin.math.max
import kotlin.math.min
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance

class TelevisionThemeTest {
    private fun contrast(first: Color, second: Color): Float {
        val a = first.luminance() + 0.05f
        val b = second.luminance() + 0.05f
        return max(a, b) / min(a, b)
    }

    @Test
    fun televisionTextAndOutlinesStandOutFromEveryThemeSurface() {
        val shades = neutralShades(television = true)
        val phone = neutralShades(television = false)
        assertTrue(contrast(shades.textMuted, Color.Black) > contrast(phone.textMuted, Color.Black))
        AppTheme.entries.forEach { theme ->
            val original = ThemeColors.getColorPalette(theme)
            val palette = original.forTelevision()
            listOf(palette.background, palette.backgroundElevated, palette.backgroundCard).forEach { surface ->
                assertTrue(contrast(shades.textSecondary, surface) >= 7f, "$theme secondary text on $surface")
                assertTrue(contrast(shades.textMuted, surface) >= 4.5f, "$theme muted text on $surface")
            }
            assertTrue(contrast(shades.border, palette.background) >= 2f, "$theme outline")
            assertTrue(contrast(palette.backgroundCard, palette.background) > contrast(original.backgroundCard, original.background))
        }
    }

    @Test
    fun layoutIsNineHundredAndSixtyWideWhateverDensityTheBoxReports() {
        assertEquals(1f, televisionUiScaleForWindow(960f))
        assertEquals(2f, televisionUiScaleForWindow(1920f))
        assertEquals(1.333f, televisionUiScaleForWindow(1280f), 0.001f)
        assertEquals(1f, televisionUiScaleForWindow(930f))
        assertEquals(1f, televisionUiScaleForWindow(320f), "picture-in-picture keeps its own density")
    }

    @Test
    fun focusedItemsRestAwayFromTheEdgesOfAList() {
        fun restingOffset(offset: Float, size: Float) =
            offset - TelevisionBringIntoViewSpec.calculateScrollDistance(offset, size, containerSize = 1_000f)

        assertEquals(300f, restingOffset(offset = 950f, size = 200f), "comes in from the far edge")
        assertEquals(300f, restingOffset(offset = -150f, size = 200f), "comes in from the near edge")
        assertEquals(200f, restingOffset(offset = 950f, size = 800f), "a large item is still shown whole")
        assertEquals(300f, restingOffset(offset = 950f, size = 1_500f), "an oversized item shows its start")
    }
}
