package com.nuvio.app.core.concurrent

import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration

private class Answer<R>(val value: R?)

/**
 * Asks [candidates] in their order of preference and returns the first answer that is not null. The next
 * one is asked when an earlier one has nothing, or has kept the caller waiting for [patience].
 */
internal suspend fun <T, R : Any> firstAnswer(
    candidates: List<T>,
    patience: Duration,
    ask: suspend (T) -> R?,
): R? = coroutineScope {
    val answers = Channel<Answer<R>>(Channel.UNLIMITED)
    val notAsked = ArrayDeque(candidates)
    var awaited = 0
    while (notAsked.isNotEmpty() || awaited > 0) {
        notAsked.removeFirstOrNull()?.let { candidate ->
            awaited++
            launch { answers.send(Answer(ask(candidate))) }
        }
        var answer = if (notAsked.isEmpty()) answers.receive() else withTimeoutOrNull(patience) { answers.receive() }
        while (answer != null) {
            awaited--
            answer.value?.let { value ->
                coroutineContext.cancelChildren()
                return@coroutineScope value
            }
            // This one had nothing. Without anyone left to ask, wait for those still thinking.
            answer = if (notAsked.isEmpty() && awaited > 0) answers.receive() else null
        }
    }
    null
}
