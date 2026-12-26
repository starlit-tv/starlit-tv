package com.nuvio.app

import android.app.Application
import android.content.Context
import android.view.KeyEvent
import androidx.test.core.app.ApplicationProvider
import com.nuvio.app.features.profiles.ProfileRepository
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Before
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** A signed-in household picks a profile while the account server is healthy, failing or malformed. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], application = Application::class, qualifiers = "w960dp-h540dp-land-television-xhdpi")
class TelevisionAccountProfileTest {
    private val tv = TelevisionTestDriver()
    private val server = MockWebServer()
    private val requestedPaths = CopyOnWriteArrayList<String>()
    private val uncaught = CopyOnWriteArrayList<Throwable>()
    private var previousHandler: Thread.UncaughtExceptionHandler? = null
    private var reply: (String) -> MockResponse = { json("[]") }

    private lateinit var profiles: String

    private fun json(body: String, code: Int = 200) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Before
    fun signIn() {
        previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { _, error -> uncaught += error }
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path.orEmpty().substringBefore('?')
                requestedPaths += path
                return reply(path)
            }
        }
        server.start()
        val context = ApplicationProvider.getApplicationContext<Context>()
        context.getSharedPreferences("server_configuration", Context.MODE_PRIVATE).edit()
            .putBoolean("custom_enabled", true)
            .putBoolean("email_password_auth", true)
            .putString("backend_url", server.url("/").toString().trimEnd('/'))
            .putString("publishable_key", "test-key")
            .commit()
        profiles = signInForTest("user-1", anonymous = false, listOf(1 to "Alex", 2 to "Sam", 3 to "Kids"))
    }

    @After
    fun close() {
        tv.close()
        server.shutdown()
        Thread.setDefaultUncaughtExceptionHandler(previousHandler)
    }

    private fun openSamWithTheRemote() {
        tv.launch()
        tv.awaitText("Sam")
        tv.awaitFocusOn("Alex")
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.awaitFocusOn("Sam")
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitText("Library")
        tv.settle(2_000)
    }

    private fun assertRapidSwitchingIsSafe() {
        runBlocking { repeat(12) { ProfileRepository.switchToProfile(1 + it % 3) } }
        tv.settle(3_000)
        assertTrue(requestedPaths.any { it.contains("/rpc/") }, "The account server was never asked: $requestedPaths")
        assertEquals(emptyList(), uncaught.map { it.stackTraceToString().take(3_000) })
    }

    @Test
    fun healthyServerFillsTheHomeScreen() {
        val titles = (1..12).joinToString(",") { """{"id":"tt$it","type":"movie","name":"Movie $it"}""" }
        reply = { path ->
            when {
                path.endsWith("sync_pull_profiles") -> json(profiles)
                path.endsWith("sync_pull_addons") ->
                    json("""[{"url":"${server.url("/addon/manifest.json")}","name":"Fixture","enabled":true,"sort_order":0}]""")
                path.endsWith("manifest.json") -> json(
                    """{"id":"fixture","version":"1.0.0","name":"Fixture","description":"d",""" +
                        """"resources":["catalog","meta","stream"],"types":["movie"],""" +
                        """"catalogs":[{"type":"movie","id":"top","name":"Top"},{"type":"movie","id":"new","name":"New"}]}""",
                )
                // Real add-ons repeat titles, and a repeated list key would end the app.
                path.contains("/catalog/") -> json("""{"metas":[$titles,$titles]}""")
                path.contains("/meta/") -> json(
                    """{"meta":{"id":"tt2","type":"movie","name":"Movie 2","description":"A film."}}""",
                )
                else -> json("[]")
            }
        }
        openSamWithTheRemote()
        tv.awaitText("Movie 2")
        tv.capture("account-home")

        // Into the content, down to the first row, then along to its third poster.
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.settle(500)
        val opened = checkNotNull(tv.focusedText()) { "No poster is focused. On screen: ${tv.texts()}" }
        tv.capture("account-poster")
        assertTrue(opened.startsWith("Movie"), "Expected a poster, but \"$opened\" is focused")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The focused poster is not outlined")

        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.await("the details page") { "Library" !in tv.texts() }
        tv.settle(1_500)
        tv.capture("account-details")
        tv.press(KeyEvent.KEYCODE_BACK)
        tv.awaitText("Library")
        tv.awaitFocusOn(opened)

        assertRapidSwitchingIsSafe()
    }

    @Test
    fun failingServerStillOpensTheProfile() {
        reply = { json("""{"message":"unavailable"}""", code = 500) }
        openSamWithTheRemote()
        assertRapidSwitchingIsSafe()
    }

    @Test
    fun malformedRepliesStillOpenTheProfile() {
        reply = { path ->
            if (path.endsWith("sync_pull_profiles")) json(profiles) else json("""{"unexpected":[1,{"a":null}]}""")
        }
        openSamWithTheRemote()
        assertRapidSwitchingIsSafe()
    }
}
