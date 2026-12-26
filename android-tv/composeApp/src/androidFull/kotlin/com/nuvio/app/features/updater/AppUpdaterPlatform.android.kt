package com.nuvio.app.features.updater

import com.nuvio.app.AndroidTelevisionRuntime
import com.nuvio.app.core.build.AppVersionConfig

/** Phone apps live in another repository; Samsung and LG releases share this one. */
internal val televisionReleaseSource = AppUpdateReleaseSource(
    owner = "starlit-tv",
    repo = "starlit-tv",
    userAgent = "Starlit-Android-TV",
    appReleases = AppReleaseNaming(
        tag = Regex("""android-tv-(?:preview-)?v(\d+\.\d+\.\d+)"""),
        assetName = { version -> "Starlit-TV-$version.apk" },
    ),
)

private val phoneReleaseSource = AppUpdateReleaseSource(
    owner = "Beelzebub2",
    repo = "starlit",
    fallbackRepositories = listOf("starlit", "nuvio-native"),
    userAgent = "Starlit-Android",
)

actual object AppUpdaterPlatform {
    actual val isSupported: Boolean = true
    actual val isDebugBuild: Boolean
        get() = AndroidAppUpdaterPlatform.isDebugBuild()
    actual val hasSingleUpdateChannel: Boolean
        get() = AndroidTelevisionRuntime.active
    actual val installsUpdatesInApp: Boolean = true

    actual val releaseSource: AppUpdateReleaseSource
        get() = if (AndroidTelevisionRuntime.active) televisionReleaseSource else phoneReleaseSource

    actual val assetSelector: AppUpdateAssetSelector
        get() = AppUpdateAssetSelector(
            fileExtensions = listOf(".apk"),
            contentTypes = listOf("application/vnd.android.package-archive"),
            preferredNameFragments = AndroidAppUpdaterPlatform.getSupportedAbis(),
            fallbackNameFragments = listOf("universal", "all"),
        )

    actual val currentVersionName: String = AppVersionConfig.VERSION_NAME
    actual suspend fun releaseRequestHeaders(): Map<String, String> = emptyMap()

    actual fun getSupportedAbis(): List<String> = AndroidAppUpdaterPlatform.getSupportedAbis()

    actual fun getIgnoredTag(): String? = AndroidAppUpdaterPlatform.getIgnoredTag()

    actual fun setIgnoredTag(tag: String?) {
        AndroidAppUpdaterPlatform.setIgnoredTag(tag)
    }

    actual fun getUpdateChannel(): String? = AndroidAppUpdaterPlatform.getUpdateChannel()

    actual fun setUpdateChannel(channel: String) {
        AndroidAppUpdaterPlatform.setUpdateChannel(channel)
    }

    actual val supportsAutomaticUpdates: Boolean
        get() = AndroidTelevisionRuntime.active

    actual fun isAutomaticUpdateEnabled(): Boolean = AndroidAppUpdaterPlatform.isAutomaticUpdateEnabled()

    actual fun setAutomaticUpdateEnabled(enabled: Boolean) {
        AndroidAppUpdaterPlatform.setAutomaticUpdateEnabled(enabled)
    }

    actual fun installWhenUnused(path: String?) {
        AndroidUnusedAppUpdateInstaller.pendingUpdatePath = path
    }

    actual suspend fun deleteFinishedUpdates() {
        AndroidAppUpdaterPlatform.deleteFinishedUpdates()
    }

    actual fun deleteDownloadedUpdate(path: String) {
        AndroidAppUpdaterPlatform.deleteDownloadedUpdate(path)
    }

    actual suspend fun downloadUpdateAsset(
        assetUrl: String,
        assetName: String,
        expectedSha256: String?,
        onProgress: (downloadedBytes: Long, totalBytes: Long?) -> Unit,
    ): Result<String> = AndroidAppUpdaterPlatform.downloadUpdateAsset(assetUrl, assetName, expectedSha256, onProgress)

    actual fun canInstallDownloadedUpdate(): Boolean = AndroidAppUpdaterPlatform.canRequestPackageInstalls()

    actual fun openInstallPermissionSettings() {
        AndroidAppUpdaterPlatform.openUnknownSourcesSettings()
    }

    actual fun installDownloadedUpdate(path: String): Result<Unit> =
        AndroidAppUpdaterPlatform.installDownloadedUpdate(path)
}
