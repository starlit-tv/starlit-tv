package com.nuvio.app.core.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.gestures.BringIntoViewSpec
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.requireDensity
import androidx.compose.ui.node.requireLayoutCoordinates
import androidx.compose.ui.platform.InspectorInfo
import androidx.compose.ui.relocation.BringIntoViewModifierNode
import androidx.compose.ui.relocation.bringIntoView
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.toSize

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

/**
 * Scrolls all of this content into view when a control inside it is focused, so that moving to a
 * button does not push the title above it off the screen. Content taller than [viewportHeight]
 * shows the focused control instead.
 */
internal fun Modifier.bringIntoViewWhole(viewportHeight: Dp): Modifier =
    this then BringIntoViewWholeElement(viewportHeight)

private data class BringIntoViewWholeElement(
    private val viewportHeight: Dp,
) : ModifierNodeElement<BringIntoViewWholeNode>() {
    override fun create() = BringIntoViewWholeNode(viewportHeight)

    override fun update(node: BringIntoViewWholeNode) {
        node.viewportHeight = viewportHeight
    }

    override fun InspectorInfo.inspectableProperties() {
        name = "bringIntoViewWhole"
        properties["viewportHeight"] = viewportHeight
    }
}

private class BringIntoViewWholeNode(
    var viewportHeight: Dp,
) : Modifier.Node(), BringIntoViewModifierNode {
    override suspend fun bringIntoView(childCoordinates: LayoutCoordinates, boundsProvider: () -> Rect?) {
        bringIntoView {
            if (!isAttached || !childCoordinates.isAttached) return@bringIntoView null
            val coordinates = requireLayoutCoordinates()
            val fits = coordinates.size.height <= with(requireDensity()) { viewportHeight.toPx() }
            if (fits) {
                Rect(Offset.Zero, coordinates.size.toSize())
            } else {
                boundsProvider()?.translate(coordinates.localPositionOf(childCoordinates, Offset.Zero))
            }
        }
    }
}
