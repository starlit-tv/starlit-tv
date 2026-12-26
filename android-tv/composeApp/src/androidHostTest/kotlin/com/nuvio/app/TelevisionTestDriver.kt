package com.nuvio.app

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.startup.Initializer
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.platform.app.InstrumentationRegistry
import com.nuvio.app.core.auth.AuthRepository
import com.nuvio.app.core.auth.AuthState
import com.nuvio.app.core.diagnostics.DiagnosticsConsent
import com.nuvio.app.core.diagnostics.UsageDiagnostics
import com.nuvio.app.core.network.ServerCapabilities
import com.nuvio.app.core.network.ServerConfiguration
import com.nuvio.app.core.network.ServerConfigurationRepository
import com.nuvio.app.core.network.ServerConfigurationStorage
import com.nuvio.app.core.network.SupabaseProvider
import com.nuvio.app.features.addons.AddonRepository
import com.nuvio.app.features.home.HomeRepository
import com.nuvio.app.features.profiles.ProfileRepository
import com.nuvio.app.features.watchprogress.WatchProgressRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.runBlocking
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.shadows.ShadowDialog
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.time.Duration
import java.util.concurrent.TimeUnit

/** Same entry point as com.starlit.tv.TelevisionActivity, which lives in the app module. */
class TestTelevisionActivity : MainActivity() {
    override val televisionExperience: Boolean = true

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        // From here frames come only as the driver lets time pass. Left alone, every frame anything
        // waits for runs at once, before the screen has been laid out.
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(FRAME_MS))
        ShadowChoreographer.setPaused(true)
    }
}

private const val FRAME_MS = 16L

/** Attaching a new window needs a frame straight away. */
private fun runFramesFreely() {
    ShadowChoreographer.setPaused(false)
    ShadowChoreographer.setFrameDelay(Duration.ofMillis(1))
}

/**
 * Starts from [userId]'s cached profiles. Repositories are process-wide, so this also replaces whatever
 * an earlier test left signed in; a stored session would need a real token exchange.
 */
internal fun signInForTest(
    userId: String,
    anonymous: Boolean,
    profiles: List<Pair<Int, String>>,
    backendUrl: String = "http://127.0.0.1:9",
    pinProtected: Set<Int> = emptySet(),
    diagnosticsAnswered: Boolean = true,
): String {
    val context = ApplicationProvider.getApplicationContext<Context>()
    // The account client keeps its session in settings that a manifest entry sets up in the real app.
    (Class.forName("com.russhwolf.settings.SettingsInitializer").getDeclaredConstructor()
        .apply { isAccessible = true }
        .newInstance() as Initializer<*>)
        .create(context)
    ServerConfigurationStorage.initialize(context)
    check(
        ServerConfigurationRepository.saveCustom(
            ServerConfiguration(
                backendUrl = backendUrl,
                publishableKey = "test-key",
                capabilities = ServerCapabilities(emailPasswordAuth = true, tvLogin = false),
                isCustom = true,
            ),
        ),
    )
    runBlocking { SupabaseProvider.reset() }
    val payload = profiles.joinToString(",", "[", "]") { (index, name) ->
        """{"id":"p$index","user_id":"$userId","profile_index":$index,"name":"$name",""" +
            """"avatar_color_hex":"#1E88E5","pin_enabled":${index in pinProtected}}"""
    }
    context.getSharedPreferences("nuvio_profile_cache", Context.MODE_PRIVATE).edit()
        .putString("profile_payload", """{"userId":"$userId","activeProfileIndex":1,"profiles":$payload}""")
        .commit()
    ProfileRepository.clearInMemory()
    AddonRepository.clearLocalState()
    HomeRepository.clear()
    WatchProgressRepository.clearLocalState()
    fun authField(name: String) = AuthRepository::class.java.getDeclaredField(name).apply { isAccessible = true }
    authField("initialized").setBoolean(AuthRepository, true)
    // The first-run question covers the home screen until it is answered.
    UsageDiagnostics.ensureLoaded()
    @Suppress("UNCHECKED_CAST")
    (UsageDiagnostics::class.java.getDeclaredField("_consent").apply { isAccessible = true }
        .get(UsageDiagnostics) as MutableStateFlow<DiagnosticsConsent>).value =
        if (diagnosticsAnswered) DiagnosticsConsent.Disabled else DiagnosticsConsent.Undecided
    @Suppress("UNCHECKED_CAST")
    (authField("_state").get(AuthRepository) as MutableStateFlow<AuthState>).value =
        AuthState.Authenticated(userId = userId, email = null, isAnonymous = anonymous)
    return payload
}

/**
 * Drives the real television activity with remote-control key events. It deliberately avoids the
 * Compose test rule: that replaces the UI dispatcher, which hides or invents threading failures.
 */
internal class TelevisionTestDriver : AutoCloseable {
    private val context: Context = ApplicationProvider.getApplicationContext()
    lateinit var scenario: ActivityScenario<TestTelevisionActivity>
        private set

    fun launch() {
        // As in the television app's manifest; the library under test has none of its own.
        context.applicationInfo.flags = context.applicationInfo.flags or ApplicationInfo.FLAG_SUPPORTS_RTL
        val component = ComponentName(context, TestTelevisionActivity::class.java)
        shadowOf(context.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = component.className
                packageName = component.packageName
                applicationInfo = context.applicationInfo
                exported = true
                theme = R.style.Theme_Nuvio
            },
        )
        // Clickables refuse focus in touch mode, which is Robolectric's default and never a television's.
        InstrumentationRegistry.getInstrumentation().setInTouchMode(false)
        runFramesFreely()
        setUpNativeImageCode()
        scenario = ActivityScenario.launch(Intent(context, TestTelevisionActivity::class.java))
    }

    /** Destroys the activity and restores it from its saved state, as Android does under pressure. */
    fun recreate() {
        runFramesFreely()
        // A frame that was scheduled while time stood still is only delivered once time moves.
        shadowOf(Looper.getMainLooper()).idleFor(FRAME_MS, TimeUnit.MILLISECONDS)
        scenario.recreate()
    }

    /** Lets background work run for real while the main looper and frame clock advance. */
    fun settle(millis: Long = 1_000) {
        repeat((millis / FRAME_MS).toInt().coerceAtLeast(1)) {
            Thread.sleep(2)
            shadowOf(Looper.getMainLooper()).idleFor(FRAME_MS, TimeUnit.MILLISECONDS)
            // Robolectric has no display, so nothing else triggers the pass that places new content.
            scenario.onActivity { activity ->
                composeRoots(topWindow(activity)).forEach { it.measureAndLayoutForTest() }
            }
        }
    }

    fun await(description: String, timeoutMs: Long = 15_000, condition: () -> Boolean) {
        val deadline = System.nanoTime() + timeoutMs * 1_000_000
        while (!condition()) {
            check(System.nanoTime() < deadline) { "Timed out waiting for $description. On screen: ${texts()}" }
            settle(FRAME_MS)
        }
    }

    fun awaitText(text: String) = await("\"$text\"") { text in texts() }

    fun awaitFocusOn(text: String) = await("focus on \"$text\", not \"${focusedText()}\"") {
        focusedText()?.contains(text) == true
    }

    fun press(vararg keyCodes: Int) = keyCodes.forEach { code ->
        pressWithoutSettling(code)
        settle(300)
    }

    fun pressWithoutSettling(code: Int) {
        scenario.onActivity { activity ->
            val root = topWindow(activity)
            val handled = root.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
            if (!handled) moveFocusLikeViewRootImpl(root, code)
            root.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
        }
    }

    /** ViewRootImpl gives an unhandled arrow key to focus navigation; dispatching to the view skips that. */
    private fun moveFocusLikeViewRootImpl(root: View, keyCode: Int) {
        val direction = when (keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> View.FOCUS_UP
            KeyEvent.KEYCODE_DPAD_DOWN -> View.FOCUS_DOWN
            KeyEvent.KEYCODE_DPAD_LEFT -> View.FOCUS_LEFT
            KeyEvent.KEYCODE_DPAD_RIGHT -> View.FOCUS_RIGHT
            else -> return
        }
        val focused = root.findFocus()
        if (focused == null) root.restoreDefaultFocus()
        else focused.focusSearch(direction)?.takeIf { it !== focused }?.requestFocus(direction)
    }

    fun nodes(): List<SemanticsNode> = buildList {
        scenario.onActivity { activity ->
            composeRoots(topWindow(activity)).forEach { addAll(it.semanticsOwner.getAllSemanticsNodes(true)) }
        }
    }

    /** Everything a viewer can read, or have read out: posters and menu icons only carry a description. */
    fun texts(): List<String> = nodes().flatMap { it.labels() }

    private fun SemanticsNode.labels(): List<String> =
        config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
            listOfNotNull(config.getOrNull(SemanticsProperties.EditableText)?.text?.ifEmpty { null }) +
            config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()

    /** Whatever a viewer would activate by pressing OK. */
    fun focusedNode(): SemanticsNode? =
        nodes().lastOrNull { it.config.getOrNull(SemanticsProperties.Focused) == true }

    fun focusedText(): String? =
        focusedNode()?.labels()?.distinct()?.takeIf { it.isNotEmpty() }?.joinToString(" ")

    /** Whether a control or label is shown whole, not cut off by the edge of the screen or a list. */
    fun isFullyOnScreen(text: String): Boolean = nodes().any { node ->
        val shown = node.boundsInRoot
        node.config.getOrNull(SemanticsProperties.Text).orEmpty().any { it.text == text } &&
            shown.height >= node.size.height - 1 && shown.width >= node.size.width - 1
    }

    /** Share of the outline just outside the focused control that is lit up in white, from 0 to 1. */
    fun litOutlineAroundFocus(): Float {
        val bounds = checkNotNull(focusedNode()) { "Nothing is focused. On screen: ${texts()}" }.boundsInRoot
        val bitmap = screenshot()
        val density = context.resources.displayMetrics.density
        val samples = 40
        fun lit(x: Float, y: Float): Boolean {
            val pixel = bitmap.getPixel(x.toInt().coerceIn(0, bitmap.width - 1), y.toInt().coerceIn(0, bitmap.height - 1))
            return Color.red(pixel) > 220 && Color.green(pixel) > 220 && Color.blue(pixel) > 220
        }
        // The ring's exact offset is a design choice; look through the band where it may be drawn.
        val offsets = generateSequence(0f) { it + density / 2 }.takeWhile { it <= 8 * density }.toList()
        val hits = (0 until samples).sumOf { index ->
            val along = 0.2f + 0.6f * index / samples
            val x = bounds.left + bounds.width * along
            val y = bounds.top + bounds.height * along
            listOf(
                offsets.any { lit(x, bounds.top - it) },
                offsets.any { lit(x, bounds.bottom + it) },
                offsets.any { lit(bounds.left - it, y) },
                offsets.any { lit(bounds.right + it, y) },
            ).count { it }
        }
        return hits / (samples * 4f)
    }

    fun screenshot(): Bitmap {
        lateinit var bitmap: Bitmap
        scenario.onActivity { activity ->
            val root = topWindow(activity)
            bitmap = Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888)
            root.draw(Canvas(bitmap))
        }
        return bitmap
    }

    /**
     * Robolectric sets its native image code up when it first decodes a file, and aborts the process if two
     * threads get there at once, as the app's image loader does. One image beforehand settles that.
     */
    private fun setUpNativeImageCode() {
        val file = File.createTempFile("pixel", ".png")
        try {
            val pixel = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
            file.outputStream().use { pixel.compress(Bitmap.CompressFormat.PNG, 100, it) }
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(file))
        } finally {
            file.delete()
        }
    }

    fun capture(name: String): Bitmap = screenshot().also { bitmap ->
        val file = File("build/television-capture/$name.png").apply { parentFile.mkdirs() }
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    override fun close() {
        if (::scenario.isInitialized) scenario.close()
    }

    /** What a viewer sees and controls: an open dialog has a window of its own above the activity. */
    private fun topWindow(activity: Activity): View {
        val dialog = ShadowDialog.getLatestDialog()?.takeIf { it.isShowing }?.window?.decorView
            ?: return activity.window.decorView
        if (!dialog.hasWindowFocus()) giveWindowFocus(dialog)
        return dialog
    }

    /** Android focuses a window when it opens; Robolectric does that for activities but not for dialogs. */
    private fun giveWindowFocus(window: View) {
        val viewRoot = View::class.java.getMethod("getViewRootImpl").invoke(window) ?: return
        ReflectionHelpers.callInstanceMethod<Unit>(
            viewRoot,
            "windowFocusChanged",
            ReflectionHelpers.ClassParameter.from(Boolean::class.javaPrimitiveType, true),
        )
    }

    private fun composeRoots(view: View): List<RootForTest> = buildList {
        if (view is RootForTest) add(view)
        if (view is ViewGroup) for (index in 0 until view.childCount) addAll(composeRoots(view.getChildAt(index)))
    }
}
