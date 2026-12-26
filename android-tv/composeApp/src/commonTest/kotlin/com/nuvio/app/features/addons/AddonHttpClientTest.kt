package com.nuvio.app.features.addons

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TestTimeSource

class AddonHttpClientTest {
    private val clock = TestTimeSource()
    private val replies = RecentReplies(capacity = 2, lifetime = 2.minutes, clock = clock)

    @Test
    fun repliesAreForgottenAfterTheirLifetime() {
        replies["a"] = "first"
        clock += 119.seconds
        assertEquals("first", replies["a"])
        clock += 2.seconds
        assertNull(replies["a"])
    }

    @Test
    fun theOldestReplyMakesRoomForANewOne() {
        replies["a"] = "first"
        replies["b"] = "second"
        replies["a"] = "first again"
        replies["c"] = "third"

        assertNull(replies["b"])
        assertEquals("first again", replies["a"])
        assertEquals("third", replies["c"])
    }
}
