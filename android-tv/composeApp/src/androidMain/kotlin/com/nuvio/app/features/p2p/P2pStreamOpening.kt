package com.nuvio.app.features.p2p

import com.nuvio.engine.NuvioStream
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okio.blackholeSink

/** The engine reads a few megabytes past what it is asked for, so this stays small. */
private const val OPENING_BYTES = 1L shl 20

/** Many files keep the index a player needs before it can start at their very end. */
private const val CLOSING_BYTES = 256L shl 10

/** Only talks to the engine's own server on this device. A torrent may take minutes to answer. */
private val loopbackClient by lazy {
    OkHttpClient.Builder().readTimeout(0, TimeUnit.MILLISECONDS).build()
}

/** Makes the torrent fetch the parts of the file that every player asks for first. */
internal suspend fun fetchOpening(stream: NuvioStream) = coroutineScope {
    openingRanges(stream.fileSize).forEach { range ->
        launch { readRange(stream.url, range) }
    }
}

internal fun openingRanges(fileSize: Long): List<LongRange> = when {
    fileSize <= 0L -> emptyList()
    fileSize <= OPENING_BYTES + CLOSING_BYTES -> listOf(0L until fileSize)
    else -> listOf(0L until OPENING_BYTES, fileSize - CLOSING_BYTES until fileSize)
}

private suspend fun readRange(url: String, range: LongRange): Unit = suspendCancellableCoroutine { continuation ->
    val request = Request.Builder().url(url).header("Range", "bytes=${range.first}-${range.last}").build()
    val call = loopbackClient.newCall(request)
    continuation.invokeOnCancellation { call.cancel() }
    call.enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) = continuation.resumeWithException(e)

        override fun onResponse(call: Call, response: Response) {
            try {
                response.use { it.body?.source()?.readAll(blackholeSink()) }
                continuation.resume(Unit)
            } catch (error: IOException) {
                continuation.resumeWithException(error)
            }
        }
    })
}
