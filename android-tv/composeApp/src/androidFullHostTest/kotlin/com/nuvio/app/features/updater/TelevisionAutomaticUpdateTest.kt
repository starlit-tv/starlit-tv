package com.nuvio.app.features.updater

import android.app.Application
import android.content.Context
import android.content.pm.ApplicationInfo
import com.nuvio.app.AndroidTelevisionRuntime
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okio.Buffer
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.File
import java.security.MessageDigest
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class TelevisionAutomaticUpdateTest {
    private val server = MockWebServer()
    private val apk = ByteArray(200_000) { (it % 251).toByte() }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)

    @BeforeTest
    fun startAsTelevision() {
        val context = RuntimeEnvironment.getApplication()
        context.getSharedPreferences("nuvio_updater", Context.MODE_PRIVATE).edit().clear().commit()
        context.applicationInfo.flags = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
        AndroidAppUpdaterPlatform.initialize(context)
        AndroidTelevisionRuntime.active = true
        AndroidUnusedAppUpdateInstaller.pendingUpdatePath = null
        server.start()
    }

    @AfterTest
    fun stop() {
        AndroidTelevisionRuntime.active = false
        AndroidUnusedAppUpdateInstaller.pendingUpdatePath = null
        scope.cancel()
        server.shutdown()
    }

    @Test
    fun aNewVersionIsDownloadedWithoutAskingAndThenOffered() {
        server.enqueue(MockResponse().setBody(Buffer().write(apk)))
        val controller = controller()
        controller.checkForUpdates(force = false, showNoUpdateFeedback = false)
        await { controller.uiState.value.downloadedUpdatePath != null }

        val state = controller.uiState.value
        assertTrue(state.showDialog)
        assertFalse(state.showInstallPermissionDialog, "Nobody asked to install yet")
        val path = assertNotNull(state.downloadedUpdatePath)
        assertTrue(File(path).readBytes().contentEquals(apk))
        assertEquals(path, AndroidUnusedAppUpdateInstaller.pendingUpdatePath)

        // The next check finds the file it already has.
        controller().apply { checkForUpdates(force = false, showNoUpdateFeedback = false) }
            .let { again -> await { again.uiState.value.downloadedUpdatePath == path } }
        assertEquals(1, server.requestCount)
    }

    @Test
    fun aDamagedDownloadIsDiscardedSilently() {
        server.enqueue(MockResponse().setBody("not the app"))
        val controller = controller()
        controller.checkForUpdates(force = false, showNoUpdateFeedback = false)
        await { server.requestCount == 1 && !controller.uiState.value.isDownloading }

        assertNull(controller.uiState.value.downloadedUpdatePath)
        assertNull(controller.uiState.value.errorMessage)
        assertFalse(controller.uiState.value.showDialog)
        assertNull(AndroidUnusedAppUpdateInstaller.pendingUpdatePath)
    }

    @Test
    fun turnedOffItOnlyAnnouncesTheUpdate() {
        val controller = controller()
        AppUpdaterPlatform.setAutomaticUpdateEnabled(false)
        controller.checkForUpdates(force = false, showNoUpdateFeedback = false)
        await { controller.uiState.value.showDialog }

        assertFalse(controller.uiState.value.isDownloading)
        assertEquals(0, server.requestCount)
    }

    private fun await(condition: () -> Boolean) {
        val deadline = System.nanoTime() + 10_000_000_000
        while (!condition()) {
            check(System.nanoTime() < deadline) { "Timed out" }
            Thread.sleep(5)
        }
    }

    private fun controller() = AppUpdaterController(scope, UpdatePreferences("1.1.0")) {
        Result.success(
            AppUpdate(
                tag = "999.0.0",
                title = "999.0.0",
                notes = "",
                releaseUrl = null,
                assetName = "Starlit-TV-999.0.0.apk",
                assetUrl = server.url("/app.apk").toString(),
                assetSizeBytes = apk.size.toLong(),
                sha256 = MessageDigest.getInstance("SHA-256").digest(apk).joinToString("") { "%02x".format(it) },
            ),
        )
    }
}
