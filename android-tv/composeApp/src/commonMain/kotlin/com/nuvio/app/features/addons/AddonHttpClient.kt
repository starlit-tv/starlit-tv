package com.nuvio.app.features.addons

import com.nuvio.app.core.concurrent.appBackgroundScope
import kotlinx.atomicfu.locks.SynchronizedObject
import kotlinx.atomicfu.locks.synchronized
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TimeMark
import kotlin.time.TimeSource

private data class AddonRequest(val url: String, val forceRefresh: Boolean)

private val requestScope = appBackgroundScope()
private val requestLock = SynchronizedObject()
private val requestsInFlight = mutableMapOf<AddonRequest, Deferred<String>>()
private val prefetchedReplies = RecentReplies(capacity = 24, lifetime = 2.minutes)

/**
 * Callers that need the same address at the same time share one request. It outlives a page that is
 * left before it finishes, so whoever asks next does not start over.
 */
internal suspend fun fetchAddonResponseText(
    url: String,
    forceRefresh: Boolean = false,
): String {
    if (!forceRefresh) prefetchedReplies[url]?.let { return it }
    return shareRequest(AddonRequest(url, forceRefresh)).await()
}

/** Asks for [url] before a page needs it, so that the page can start with the answer. */
internal fun prefetchAddonResponse(url: String) {
    if (prefetchedReplies[url] != null) return
    requestScope.launch {
        try {
            prefetchedReplies[url] = shareRequest(AddonRequest(url, forceRefresh = false)).await()
        } catch (cancellation: CancellationException) {
            throw cancellation
        } catch (_: Exception) {
            // The page asks again and tells the viewer if that fails too.
        }
    }
}

private fun shareRequest(request: AddonRequest): Deferred<String> =
    synchronized(requestLock) {
        requestsInFlight[request] ?: requestScope.async(start = CoroutineStart.LAZY) {
            if (request.forceRefresh) {
                httpGetTextWithHeaders(url = request.url, headers = mapOf("Cache-Control" to "no-cache"))
            } else {
                httpGetText(request.url)
            }
        }.also { created ->
            requestsInFlight[request] = created
            created.invokeOnCompletion { synchronized(requestLock) { requestsInFlight.remove(request) } }
        }
    }.also { it.start() }

/** Keeps a few replies for a short while; after [lifetime] an add-on may well have something else to say. */
internal class RecentReplies(
    private val capacity: Int,
    private val lifetime: Duration,
    private val clock: TimeSource = TimeSource.Monotonic,
) {
    private class Reply(val text: String, val expiry: TimeMark)

    private val lock = SynchronizedObject()
    private val replies = LinkedHashMap<String, Reply>()

    operator fun get(url: String): String? = synchronized(lock) {
        val reply = replies[url] ?: return@synchronized null
        if (reply.expiry.hasPassedNow()) {
            replies.remove(url)
            null
        } else {
            reply.text
        }
    }

    operator fun set(url: String, text: String): Unit = synchronized(lock) {
        replies.remove(url)
        replies[url] = Reply(text, clock.markNow() + lifetime)
        while (replies.size > capacity) replies.remove(replies.keys.first())
    }
}
