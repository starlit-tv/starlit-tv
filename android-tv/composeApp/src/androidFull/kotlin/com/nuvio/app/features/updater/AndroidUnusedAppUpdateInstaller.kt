package com.nuvio.app.features.updater

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.RequiresApi
import com.nuvio.app.core.concurrent.appBackgroundScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.File

private const val TAG = "AppUpdate"

/**
 * Installs a downloaded update once the viewer has left the app, so that it never interrupts anything.
 *
 * From Android 12 on, an app may replace itself without a question once the viewer has let it install
 * updates. Earlier versions always ask, and there would be nobody left to answer.
 */
internal object AndroidUnusedAppUpdateInstaller : Application.ActivityLifecycleCallbacks {
    private const val UNUSED_DELAY_MS = 15_000L

    @Volatile
    var pendingUpdatePath: String? = null

    private val scope = appBackgroundScope(Dispatchers.IO)
    private val handler = Handler(Looper.getMainLooper())
    private var visibleActivities = 0

    fun register(application: Application) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) application.registerActivityLifecycleCallbacks(this)
    }

    override fun onActivityStarted(activity: Activity) {
        visibleActivities++
        handler.removeCallbacksAndMessages(null)
    }

    override fun onActivityStopped(activity: Activity) {
        visibleActivities--
        if (visibleActivities > 0 || activity.isChangingConfigurations) return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        val context = activity.applicationContext
        handler.postDelayed({ installIfUnused(context) }, UNUSED_DELAY_MS)
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun installIfUnused(context: Context) {
        val update = pendingUpdatePath?.let(::File)?.takeIf(File::isFile) ?: return
        if (visibleActivities > 0 || isWorkingForTheViewer()) return
        if (!AndroidAppUpdaterPlatform.canRequestPackageInstalls()) return
        scope.launch {
            try {
                install(context, update)
            } catch (error: Exception) {
                Log.w(TAG, "Could not hand the update to the system", error)
            }
        }
    }

    /** Playback, casting and downloads go on behind other apps in foreground services. */
    private fun isWorkingForTheViewer(): Boolean {
        val process = ActivityManager.RunningAppProcessInfo().also(ActivityManager::getMyMemoryState)
        return process.importance < ActivityManager.RunningAppProcessInfo.IMPORTANCE_SERVICE
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun install(context: Context, apk: File) {
        val installer = context.packageManager.packageInstaller
        // A session the system never finished would keep a second copy of the app on the disk.
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            setSize(apk.length())
            setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
            session.openWrite("update.apk", 0, apk.length()).use { output ->
                apk.inputStream().use { it.copyTo(output) }
                session.fsync(output)
            }
            val result = PendingIntent.getBroadcast(
                context,
                sessionId,
                Intent(context, AppUpdateResultReceiver::class.java),
                // The system fills in the outcome.
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
            )
            session.commit(result.intentSender)
        }
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
}

/** Hears how an install went when it did not work out; a successful one has already closed the app. */
class AppUpdateResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_SUCCESS) return
        Log.i(TAG, "Update not installed: $status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
        // The system wants an answer after all, or refused. The app offers the update again when it is opened.
        AndroidUnusedAppUpdateInstaller.pendingUpdatePath = null
        val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
        runCatching { context.packageManager.packageInstaller.abandonSession(sessionId) }
    }
}
