package com.nuvio.app.features.p2p

import kotlin.test.Test
import kotlin.test.assertEquals

class P2pStreamOpeningTest {
    private val megabyte = 1L shl 20

    @Test
    fun aFilmIsFetchedAtBothEnds() {
        val size = 4_000 * megabyte
        assertEquals(
            listOf(0L until megabyte, size - megabyte / 4 until size),
            openingRanges(size),
        )
    }

    @Test
    fun aSmallFileIsFetchedOnce() {
        assertEquals(listOf(0L until megabyte), openingRanges(megabyte))
        assertEquals(emptyList(), openingRanges(0))
    }
}
