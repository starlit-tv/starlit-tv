package com.nuvio.app.core.concurrent

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.time.Duration.Companion.seconds

@OptIn(ExperimentalCoroutinesApi::class)
class FirstAnswerTest {
    @Test
    fun aQuickFirstChoiceIsTheOnlyOneAsked() = runTest {
        val asked = mutableListOf<String>()
        val answer = firstAnswer(listOf("a", "b"), patience = 4.seconds) { candidate ->
            asked += candidate
            delay(1_000)
            candidate
        }
        assertEquals("a", answer)
        assertEquals(listOf("a"), asked)
    }

    @Test
    fun aSilentFirstChoiceDoesNotHoldUpTheNext() = runTest {
        val answer = firstAnswer(listOf("silent", "b"), patience = 4.seconds) { candidate ->
            if (candidate == "silent") awaitCancellation()
            delay(500)
            candidate
        }
        assertEquals("b", answer)
        assertEquals(4_500, currentTime)
    }

    @Test
    fun aChoiceWithNothingIsFollowedAtOnce() = runTest {
        val answer = firstAnswer(listOf("empty", "b"), patience = 4.seconds) { candidate ->
            candidate.takeIf { it == "b" }
        }
        assertEquals("b", answer)
        assertEquals(0, currentTime)
    }

    @Test
    fun aSlowFirstChoiceStillCountsWhenTheRestHaveNothing() = runTest {
        val answer = firstAnswer(listOf("slow", "empty"), patience = 4.seconds) { candidate ->
            if (candidate == "slow") delay(9_000)
            candidate.takeIf { it == "slow" }
        }
        assertEquals("slow", answer)
        assertEquals(9_000, currentTime)
    }

    @Test
    fun nobodyHavingAnythingEndsTheSearch() = runTest {
        assertNull(firstAnswer(listOf("a", "b", "c"), patience = 4.seconds) { null as String? })
        assertNull(firstAnswer(emptyList<String>(), patience = 4.seconds) { it })
    }
}
