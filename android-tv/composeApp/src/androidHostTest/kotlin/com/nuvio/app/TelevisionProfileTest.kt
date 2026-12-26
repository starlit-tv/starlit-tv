package com.nuvio.app

import android.app.Application
import android.view.KeyEvent
import com.nuvio.app.features.profiles.ProfileRepository
import org.junit.After
import org.junit.Before
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** A guest household on a television, using only the remote. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], application = Application::class, qualifiers = "w960dp-h540dp-land-television-xhdpi")
class TelevisionProfileTest {
    private val tv = TelevisionTestDriver()

    @Before
    fun signInAsGuestWithThreeProfiles() {
        signInForTest("guest", anonymous = true, listOf(1 to "Alex", 2 to "Sam", 3 to "Kids"))
    }

    @After
    fun close() = tv.close()

    private fun openPicker() {
        tv.launch()
        tv.awaitText("Sam")
        tv.awaitFocusOn("Alex")
    }

    @Test
    fun remoteAlwaysShowsWhatItWillOpen() {
        openPicker()
        tv.settle(1_500)
        tv.capture("picker")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The first profile is not outlined")

        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.awaitFocusOn("Sam")
        tv.settle(500)
        tv.capture("picker-moved")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The outline did not follow the remote")

        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitText("Library")
        assertEquals(2, ProfileRepository.state.value.activeProfile?.profileIndex)
        tv.settle(1_500)
        assertNotNull(tv.focusedNode(), "Nothing is focused on the home screen")
        tv.capture("home")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The home screen does not show where the remote is")
    }

    @Test
    fun everyTabKeepsTheRemoteVisible() {
        openPicker()
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitText("Library")
        tv.awaitFocusOn("Home")
        listOf("Search", "Library", "Settings").forEach { tab ->
            tv.press(KeyEvent.KEYCODE_DPAD_DOWN)
            tv.awaitFocusOn(tab)
            tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
            tv.settle(1_000)
            tv.capture("tab-$tab")
            assertTrue(tv.litOutlineAroundFocus() > 0.9f, "$tab is not outlined")
        }
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.settle(500)
        tv.capture("settings-content")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The settings page does not show where the remote is")
    }

    @Test
    fun recreationWhileAProfileOpensStillReachesHome() {
        openPicker()
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.awaitFocusOn("Sam")
        tv.pressWithoutSettling(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.scenario.recreate()
        tv.awaitText("Library")
        assertEquals(2, ProfileRepository.state.value.activeProfile?.profileIndex)
    }

    @Test
    fun recreationOnHomeStaysOnHome() {
        openPicker()
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitText("Library")
        tv.scenario.recreate()
        tv.awaitText("Library")
        assertTrue("Sam" !in tv.texts(), "The profile picker came back")
    }
}
