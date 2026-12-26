package com.nuvio.app.features.streams

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import com.nuvio.app.LocalTelevisionUi
import com.nuvio.app.features.p2p.P2pStreamRequest
import com.nuvio.app.features.p2p.P2pStreamingEngine
import kotlinx.coroutines.delay

/** Long enough to tell a viewer who reads a source from one who scrolls past it. */
private const val RestingDelayMs = 900L

/**
 * Lets the torrent the remote rests on find its peers and fetch its opening before it is chosen. It is
 * skipped when a debrid service would play the source, because then nothing may contact the peers.
 */
@Composable
internal fun TorrentWarmUp(focused: StreamItem?, debridEnabled: Boolean) {
    if (!LocalTelevisionUi.current) return
    val request = focused?.takeUnless { debridEnabled }?.toP2pRequest()
    LaunchedEffect(request) {
        if (request == null) return@LaunchedEffect
        delay(RestingDelayMs)
        P2pStreamingEngine.warmUp(request)
    }
    DisposableEffect(Unit) {
        onDispose { P2pStreamingEngine.coolDown() }
    }
}

internal fun StreamItem.toP2pRequest(): P2pStreamRequest? {
    if (!needsLocalDebridResolve) return null
    return P2pStreamRequest(
        infoHash = p2pInfoHash ?: return null,
        fileIdx = p2pFileIdx,
        filename = behaviorHints.filename,
        trackers = p2pTrackers,
    )
}
