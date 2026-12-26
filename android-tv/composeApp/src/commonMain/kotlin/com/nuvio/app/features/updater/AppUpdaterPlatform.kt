package com.nuvio.app.features.updater

data class AppUpdateReleaseSource(
    val owner: String,
    val repo: String,
    val channelBranch: String? = null,
    val includePrereleases: Boolean = false,
    val userAgent: String,
    val privateRepository: Boolean = false,
    /** Checked only if the primary repository was renamed or is missing. */
    val fallbackRepositories: List<String> = emptyList(),
    /** Set when the repository publishes several apps, so that only this one's releases are offered. */
    val appReleases: AppReleaseNaming? = null,
)

/** How one app's releases are told apart from the others in the same repository. */
data class AppReleaseNaming(
    /** Matches a whole release tag; its first group is the version. */
    val tag: Regex,
    val assetName: (version: String) -> String,
)

data class AppUpdateAssetSelector(
    val fileExtensions: List<String>,
    val contentTypes: List<String> = emptyList(),
    val preferredNameFragments: List<String> = emptyList(),
    val fallbackNameFragments: List<String> = emptyList(),
)

expect object AppUpdaterPlatform {
    val isSupported: Boolean
    val isDebugBuild: Boolean
    val hasSingleUpdateChannel: Boolean
    /** Whether the running installation can apply an update through the app. */
    val installsUpdatesInApp: Boolean

    fun getSupportedAbis(): List<String>

    val releaseSource: AppUpdateReleaseSource

    val assetSelector: AppUpdateAssetSelector

    val currentVersionName: String

    suspend fun releaseRequestHeaders(): Map<String, String>

    fun getIgnoredTag(): String?

    fun setIgnoredTag(tag: String?)

    fun getUpdateChannel(): String?

    fun setUpdateChannel(channel: String)

    /** Whether this app downloads new versions by itself and installs them once the viewer leaves. */
    val supportsAutomaticUpdates: Boolean

    fun isAutomaticUpdateEnabled(): Boolean

    fun setAutomaticUpdateEnabled(enabled: Boolean)

    /** Hands over a downloaded update to be installed when the app is no longer in use, or takes it back. */
    fun installWhenUnused(path: String?)

    /** Installers left over from finished updates. They are as large as the app itself. */
    suspend fun deleteFinishedUpdates()

    fun deleteDownloadedUpdate(path: String)

    suspend fun downloadUpdateAsset(
        assetUrl: String,
        assetName: String,
        expectedSha256: String? = null,
        onProgress: (downloadedBytes: Long, totalBytes: Long?) -> Unit,
    ): Result<String>

    fun canInstallDownloadedUpdate(): Boolean

    fun openInstallPermissionSettings()

    fun installDownloadedUpdate(path: String): Result<Unit>
}
