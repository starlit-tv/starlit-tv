package com.nuvio.app.features.updater

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** The repository publishes Samsung, LG and Android TV files; only the last can update this app. */
class TelevisionReleaseTest {
    private val digest = "a".repeat(64)
    private val naming = checkNotNull(televisionReleaseSource.appReleases)

    private fun release(tag: String, vararg assets: Pair<String, String?>, draft: Boolean = false) =
        """{"tag_name":"$tag","name":"Release $tag","body":"Notes","draft":$draft,"prerelease":true,"assets":[""" +
            assets.joinToString(",") { (name, sha256) ->
                """{"name":"$name","browser_download_url":"https://example.com/$name","size":42,"digest":${sha256?.let { "\"sha256:$it\"" }}}"""
            } + "]}"

    private fun select(vararg releases: String) =
        AppUpdaterRepository.selectAppRelease(releases.joinToString(",", "[", "]"), naming)

    @Test
    fun theHighestAndroidTvVersionWins() {
        val update = select(
            release("tv-preview-v2.0.0", "Starlit-TV-2.0.0.wgt" to digest),
            release("android-tv-preview-v1.34.9", "Starlit-TV-1.34.9.apk" to digest),
            release("android-tv-preview-v1.34.10", "SHA256SUMS-Android-TV.txt" to digest, "Starlit-TV-1.34.10.apk" to digest),
        )
        assertEquals("1.34.10", update?.tag)
        assertEquals("https://example.com/Starlit-TV-1.34.10.apk", update?.assetUrl)
        assertEquals(digest, update?.sha256)
    }

    @Test
    fun stableTagsAreRecognisedToo() {
        assertEquals("1.40.0", select(release("android-tv-v1.40.0", "Starlit-TV-1.40.0.apk" to digest))?.tag)
    }

    @Test
    fun releasesThatCannotBeInstalledSafelyArePassedOver() {
        assertNull(select(release("tv-preview-v2.0.0", "Starlit-TV-2.0.0.apk" to digest)))
        assertNull(select(release("android-tv-preview-v1.35.0", "Starlit-TV-1.35.0.apk" to null)))
        assertNull(select(release("android-tv-preview-v1.35.0", "Starlit-TV-1.35.0.apk" to "short")))
        assertNull(select(release("android-tv-preview-v1.35.0", "Other-1.35.0.apk" to digest)))
        assertNull(select(release("android-tv-preview-v1.35.0", "Starlit-TV-1.35.0.apk" to digest, draft = true)))
        assertNull(select())
    }
}
