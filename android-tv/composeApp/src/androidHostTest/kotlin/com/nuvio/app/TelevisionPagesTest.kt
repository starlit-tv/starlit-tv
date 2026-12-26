package com.nuvio.app

import android.app.Application
import android.view.KeyEvent
import com.nuvio.app.features.addons.AddonRepository
import com.nuvio.app.features.home.HomeRepository
import com.nuvio.app.features.player.PlayerPlaybackSnapshot
import com.nuvio.app.features.watchprogress.WatchProgressPlaybackSession
import com.nuvio.app.features.watchprogress.WatchProgressRepository
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okio.Buffer
import org.junit.After
import org.junit.Before
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Walks the root pages of a household with add-ons, artwork and something left to finish. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], application = Application::class, qualifiers = "w960dp-h540dp-land-television-xhdpi")
class TelevisionPagesTest {
    private val tv = TelevisionTestDriver()
    private val server = MockWebServer()
    private val requestedPaths = CopyOnWriteArrayList<String>()

    /** While this is closed, the add-on accepts requests and does not answer them. */
    @Volatile
    private var addonAnswers = CountDownLatch(0)

    private val titles = listOf(
        "Northern Lights", "The Quiet Harbour", "Copper Sky", "Glass Mountains", "Last Train East", "Saltwater",
        "A Winter Orchard", "The Cartographer", "Paper Moons", "Low Tide", "Ember Road", "Hollow Pines",
    )

    private fun json(body: String) = MockResponse().setHeader("Content-Type", "application/json").setBody(body)

    private fun artwork(seed: Int, width: Int, height: Int): MockResponse =
        MockResponse().setHeader("Content-Type", "image/png").setBody(Buffer().write(fixtureArtwork(seed, width, height)))

    private fun title(number: Int): String {
        val name = titles[(number - 1) % titles.size]
        return """"id":"tt$number","type":"movie","name":"$name","poster":"${server.url("/poster/$number")}",""" +
            """"releaseInfo":"${2010 + number}","imdbRating":"${6 + number % 4}.${number % 10}","genres":["Drama","Adventure"]"""
    }

    private fun details(number: Int) = title(number) + ""","background":"${server.url("/backdrop/$number")}",""" +
        """"runtime":"1h 5${number % 10}m","description":"Two sisters cross a frozen country to bring home the one """ +
        """person who can still explain what happened on the night the lights went out, and find the way back has changed.""""

    private fun reply(path: String): MockResponse {
        fun number() = path.substringAfterLast('/').removeSuffix(".json").removePrefix("tt").toInt()
        val profile = """{"id":"p1","user_id":"user-tv","profile_index":1,"name":"Alex","avatar_color_hex":"#1E88E5"}"""
        return when {
            path.contains("/poster/") -> artwork(number(), 300, 450)
            path.contains("/backdrop/") -> artwork(number() + 500, 960, 540)
            path.endsWith("sync_pull_profiles") -> json("[$profile]")
            path.endsWith("/rest/v1/addons") ->
                json("""[{"url":"${server.url("/addon/manifest.json")}","name":"Fixture","enabled":true,"sort_order":0}]""")
            path.endsWith("manifest.json") -> json(
                """{"id":"fixture","version":"1.0.0","name":"Fixture","description":"d",""" +
                    """"resources":["catalog","meta","stream"],"types":["movie"],"catalogs":[""" +
                    """{"type":"movie","id":"top","name":"Popular","extra":[{"name":"search"},{"name":"skip"}]},""" +
                    """{"type":"movie","id":"new","name":"New releases"},{"type":"movie","id":"award","name":"Award winners"}]}""",
            )
            path.contains("search=low", ignoreCase = true) -> json("""{"metas":[{${title(10)}}]}""")
            path.contains("search=") -> json("""{"metas":[]}""")
            path.contains("/catalog/") -> {
                val offset = when { path.contains("/new") -> 12; path.contains("/award") -> 24; else -> 0 }
                json("""{"metas":[${(1..12).joinToString(",") { "{${title(it + offset)}}" }}]}""")
            }
            path.contains("/meta/") -> json("""{"meta":{${details(number())}}}""")
            path.contains("/stream/") -> json(
                """{"streams":[{"name":"Fixture 4K","title":"First source\n2160p HDR 18 GB","url":"https://127.0.0.1:9/a.mp4"},""" +
                    """{"name":"Fixture 1080p","title":"Second source\n1080p 6 GB","url":"https://127.0.0.1:9/b.mp4"},""" +
                    """{"name":"Fixture 720p","title":"Third source\n720p 2 GB","url":"https://127.0.0.1:9/c.mp4"}]}""",
            )
            else -> json("[]")
        }
    }

    @Before
    fun signIn() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path.orEmpty().substringBefore('?')
                requestedPaths += path
                if (path.startsWith("/addon/")) addonAnswers.await(30, TimeUnit.SECONDS)
                return reply(path)
            }
        }
        server.start()
        signInForTest(
            userId = "user-tv",
            anonymous = false,
            profiles = listOf(1 to "Alex"),
            backendUrl = server.url("/").toString().trimEnd('/'),
        )
    }

    @After
    fun close() {
        addonAnswers.countDown()
        tv.close()
        server.shutdown()
    }

    /** Artwork loads and fades in by the clock on the wall, and the fade begins when it is first drawn. */
    private fun captureWithArtwork(name: String) {
        repeat(6) {
            tv.settle(500)
            Thread.sleep(100)
        }
        tv.capture(name)
        Thread.sleep(500)
        tv.capture(name)
    }

    @Test
    fun homeShowsTheFocusedTitleAndRemembersThePlace() {
        tv.launch()
        tv.awaitFocusOn("Northern Lights")
        captureWithArtwork("pages-home")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The first poster is not outlined")
        assertTrue(tv.texts().any { it.startsWith("Two sisters") }, "The plot of the focused title is missing")

        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.awaitFocusOn("Copper Sky")
        tv.press(KeyEvent.KEYCODE_DPAD_DOWN)
        captureWithArtwork("pages-home-second-row")
        tv.press(KeyEvent.KEYCODE_DPAD_UP)
        tv.awaitFocusOn("Copper Sky")

        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitFocusOn("Play")
        captureWithArtwork("pages-details")
        tv.press(KeyEvent.KEYCODE_DPAD_RIGHT)
        tv.settle(600)
        tv.capture("pages-details-action")
        tv.press(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitFocusOn("Fixture 4K")
        captureWithArtwork("pages-sources")
        tv.press(KeyEvent.KEYCODE_BACK)
        tv.awaitFocusOn("Play")
        tv.press(KeyEvent.KEYCODE_BACK)
        tv.awaitFocusOn("Copper Sky")

        repeat(3) { tv.press(KeyEvent.KEYCODE_DPAD_LEFT) }
        tv.awaitFocusOn("Home")
        tv.settle(500)
        tv.capture("pages-menu")

        listOf("Search", "Library", "Settings").forEach { tab ->
            tv.press(KeyEvent.KEYCODE_DPAD_DOWN)
            tv.awaitFocusOn(tab)
        }
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.settle(1_000)
        tv.capture("pages-settings")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The settings page does not show where the remote is")
    }

    @Test
    fun aSearchIsTypedAndItsResultsAreReachedByRemote() {
        tv.launch()
        tv.awaitFocusOn("Northern Lights")
        tv.press(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_DOWN)
        tv.awaitFocusOn("Search")
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitFocusOn("Search films, series and anime")
        tv.press(KeyEvent.KEYCODE_L, KeyEvent.KEYCODE_O, KeyEvent.KEYCODE_W)
        tv.awaitText("Low Tide")

        tv.press(KeyEvent.KEYCODE_DPAD_DOWN)
        tv.awaitFocusOn("Low Tide")
        captureWithArtwork("pages-search")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The result is not outlined")
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitFocusOn("Play")
        tv.press(KeyEvent.KEYCODE_BACK)
        tv.awaitFocusOn("Low Tide")

        // Left first walks through the three letters, and leads to the menu once there are none left.
        tv.press(KeyEvent.KEYCODE_DPAD_UP)
        tv.awaitFocusOn("low")
        repeat(3) { tv.press(KeyEvent.KEYCODE_DPAD_LEFT) }
        tv.awaitFocusOn("low")
        tv.press(KeyEvent.KEYCODE_DPAD_LEFT)
        tv.awaitFocusOn("Search")
    }

    @Test
    fun leftAndRightCrossBetweenThePageAndTheMenuHoweverQuicklyTheyArePressed() = crossBetweenPageAndMenu(
        towardsMenu = KeyEvent.KEYCODE_DPAD_LEFT,
        towardsPage = KeyEvent.KEYCODE_DPAD_RIGHT,
    )

    @Test
    @Config(qualifiers = "ar-ldrtl-w960dp-h540dp-land-television-xhdpi")
    fun theMenuIsOnTheRightInARightToLeftLanguage() = crossBetweenPageAndMenu(
        towardsMenu = KeyEvent.KEYCODE_DPAD_RIGHT,
        towardsPage = KeyEvent.KEYCODE_DPAD_LEFT,
    )

    private fun crossBetweenPageAndMenu(towardsMenu: Int, towardsPage: Int) {
        addonAnswers = CountDownLatch(1)
        tv.launch()
        tv.await("the remote to wait in the open menu") { tv.focusedText() != null }
        val menuEntry = tv.focusedText()
        addonAnswers.countDown()
        tv.awaitFocusOn("Northern Lights")
        // The menu is still closing when the first press comes.
        repeat(3) {
            tv.pressWithoutSettling(towardsMenu)
            assertEquals(menuEntry, tv.focusedText())
            tv.pressWithoutSettling(towardsPage)
            assertEquals("Northern Lights", tv.focusedText())
        }
        tv.settle(1_000)

        tv.press(towardsMenu)
        assertEquals(menuEntry, tv.focusedText())
        tv.press(towardsPage)
        assertEquals("Northern Lights", tv.focusedText())
        tv.press(towardsPage)
        assertEquals("The Quiet Harbour", tv.focusedText())
        tv.press(towardsMenu, towardsMenu)
        assertEquals(menuEntry, tv.focusedText())
    }

    private fun watchHalfOf(number: Int) {
        WatchProgressRepository.upsertPlaybackProgress(
            session = WatchProgressPlaybackSession(
                profileId = 1,
                contentType = "movie",
                parentMetaId = "tt$number",
                parentMetaType = "movie",
                videoId = "tt$number",
                title = titles[number - 1],
                poster = server.url("/poster/$number").toString(),
                background = server.url("/backdrop/$number").toString(),
            ),
            snapshot = PlayerPlaybackSnapshot(isLoading = false, durationMs = 6_000_000, positionMs = 1_500_000L + number * 200_000),
            syncRemote = false,
        )
    }

    @Test
    fun aFilmLeftHalfwayCanBeContinuedFromHome() {
        tv.launch()
        tv.awaitFocusOn("Northern Lights")
        listOf(4, 7, 9).forEach { number ->
            watchHalfOf(number)
            // The most recent one comes first.
            Thread.sleep(5)
        }
        // The row appears above the one the remote was on, and nobody has touched the remote yet.
        tv.awaitText("Continue Watching")
        tv.awaitFocusOn("Paper Moons")
        captureWithArtwork("pages-continue")
        assertTrue(tv.litOutlineAroundFocus() > 0.9f, "The film to continue is not outlined")
    }

    @Test
    fun knownRowsAndDetailsDoNotWaitForASlowAddon() {
        tv.launch()
        tv.awaitFocusOn("Northern Lights")
        // The plot is only in the details, so by now the app has both the rows and this title.
        tv.await("the plot of the focused title") { tv.texts().any { it.startsWith("Two sisters") } }

        addonAnswers = CountDownLatch(1)
        requestedPaths.clear()
        HomeRepository.clear()
        AddonRepository.clearLocalState()
        AddonRepository.initialize()
        tv.awaitText("Copper Sky")
        tv.awaitFocusOn("Northern Lights")
        tv.press(KeyEvent.KEYCODE_DPAD_CENTER)
        tv.awaitFocusOn("Play")
        assertTrue(tv.texts().any { it.startsWith("Two sisters") }, "The details page is incomplete: ${tv.texts()}")

        assertEquals(1, addonAnswers.count, "The add-on was meant to stay silent")
        assertTrue(requestedPaths.any { it.contains("/catalog/") }, "The rows were not refreshed: $requestedPaths")
    }
}
