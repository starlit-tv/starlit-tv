package com.nuvio.app.features.streams

import com.nuvio.app.features.p2p.P2pStreamRequest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class TorrentWarmUpTest {
    private val hash = "0123456789abcdef0123456789abcdef01234567"

    private fun stream(url: String? = null, infoHash: String? = null) = StreamItem(
        name = "Source",
        url = url,
        infoHash = infoHash,
        fileIdx = 3,
        sources = listOf("tracker:udp://tracker.example:1337", "dht:$hash"),
        addonName = "Fixture",
        addonId = "fixture",
        behaviorHints = StreamBehaviorHints(filename = "Film.mkv"),
    )

    @Test
    fun aTorrentIsWarmedWithWhatPlaybackWillAskFor() {
        assertEquals(
            P2pStreamRequest(
                infoHash = hash,
                fileIdx = 3,
                filename = "Film.mkv",
                trackers = listOf("udp://tracker.example:1337"),
            ),
            stream(infoHash = hash).toP2pRequest(),
        )
    }

    @Test
    fun aDirectSourceNeedsNoPeers() {
        assertNull(stream(url = "https://example.com/film.mkv", infoHash = hash).toP2pRequest())
        assertNull(stream(url = "https://example.com/film.mkv").toP2pRequest())
    }
}
