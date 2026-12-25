import org.gradle.api.DefaultTask
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.Optional
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.TaskAction
import java.util.Properties

// Shared runtime configuration generator imported from legacy release aaee93c7.
abstract class GenerateRuntimeConfigsTask : DefaultTask() {
    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Optional
    @get:InputFile
    abstract val localPropertiesFile: RegularFileProperty

    @get:Input
    abstract val appVersionName: Property<String>

    @get:Input
    abstract val appVersionCode: Property<Int>

    @get:Input
    abstract val desktopAppVersionName: Property<String>

    @get:Input
    abstract val desktopAppVersionCode: Property<Int>

    @get:Input
    abstract val supabaseUrl: Property<String>

    @get:Input
    abstract val supabaseAnonKey: Property<String>

    @get:Input
    abstract val supabaseFallbackUrl: Property<String>

    @get:Input
    abstract val starlitServerUrl: Property<String>

    @get:Input
    abstract val sentryDsn: Property<String>

    @get:Input
    abstract val sentryDesktopDsn: Property<String>

    @get:Input
    abstract val sentryEnvironment: Property<String>

    @get:Input
    abstract val tmdbApiKey: Property<String>

    @get:Input
    abstract val traktClientId: Property<String>

    @get:Input
    abstract val traktRedirectUri: Property<String>

    @get:Input
    abstract val simklClientId: Property<String>

    @get:Input
    abstract val simklRedirectUri: Property<String>

    @get:Input
    abstract val simklAppName: Property<String>

    @get:Input
    abstract val mdbListClientId: Property<String>

    @TaskAction
    fun generate() {
        val props = Properties()
        localPropertiesFile.asFile.orNull?.takeIf { it.exists() }?.inputStream()?.use { props.load(it) }

        val outDir = outputDir.get().asFile
        outDir.resolve("com/nuvio/app/core/network").apply {
            mkdirs()
            resolve("SupabaseConfig.kt").writeText(
                """
                |package com.nuvio.app.core.network
                |
                |object SupabaseConfig {
                |    const val STARLIT_URL = "${starlitServerUrl.get()}"
                |    const val URL = "${supabaseUrl.get()}"
                |    const val ANON_KEY = "${supabaseAnonKey.get()}"
                |    const val FALLBACK_URL = "${supabaseFallbackUrl.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/core/diagnostics").apply {
            mkdirs()
            resolve("SentryConfig.kt").writeText(
                """
                |package com.nuvio.app.core.diagnostics
                |
                |object SentryConfig {
                |    const val DSN = "${sentryDsn.get()}"
                |    const val DESKTOP_DSN = "${sentryDesktopDsn.get()}"
                |    const val ENVIRONMENT = "${sentryEnvironment.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/tmdb").apply {
            mkdirs()
            resolve("TmdbConfig.kt").writeText(
                """
                |package com.nuvio.app.features.tmdb
                |
                |object TmdbConfig {
                |    const val API_KEY = "${tmdbApiKey.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/trakt").apply {
            mkdirs()
            resolve("TraktConfig.kt").writeText(
                """
                |package com.nuvio.app.features.trakt
                |
                |object TraktConfig {
                |    const val CLIENT_ID = "${traktClientId.get()}"
                |    const val REDIRECT_URI = "${traktRedirectUri.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/simkl").apply {
            mkdirs()
            resolve("SimklConfig.kt").writeText(
                """
                |package com.nuvio.app.features.simkl
                |
                |object SimklConfig {
                |    const val CLIENT_ID = "${simklClientId.get()}"
                |    const val REDIRECT_URI = "${simklRedirectUri.get()}"
                |    const val APP_NAME = "${simklAppName.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/discordrpc").apply {
            mkdirs()
            resolve("DiscordConfig.kt").writeText(
                """
                |package com.nuvio.app.features.discordrpc
                |
                |object DiscordConfig {
                |    const val CLIENT_ID = "${props.getProperty("NUVIO_DISCORD_CLIENT_ID", "1538974392376369212")}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/mdblist").apply {
            mkdirs()
            resolve("MdbListConfig.kt").writeText(
                """
                |package com.nuvio.app.features.mdblist
                |
                |object MdbListConfig {
                |    const val CLIENT_ID = "${mdbListClientId.get()}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/player/skip").apply {
            mkdirs()
            resolve("IntroDbConfig.kt").writeText(
                """
                |package com.nuvio.app.features.player.skip
                |
                |object IntroDbConfig {
                |    const val URL = "${props.getProperty("INTRODB_API_URL", "").ifBlank { "https://api.introdb.app" }}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/details").apply {
            mkdirs()
            resolve("ImdbEpisodeRatingsConfig.kt").writeText(
                """
                |package com.nuvio.app.features.details
                |
                |object ImdbEpisodeRatingsConfig {
                |    const val IMDB_RATINGS_API_BASE_URL = "${props.getProperty("IMDB_RATINGS_API_BASE_URL", "")}"
                |    const val IMDB_TAPFRAME_API_BASE_URL = "${props.getProperty("IMDB_TAPFRAME_API_BASE_URL", "")}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/debrid").apply {
            mkdirs()
            resolve("PremiumizeConfig.kt").writeText(
                """
                |package com.nuvio.app.features.debrid
                |
                |object PremiumizeConfig {
                |    const val CLIENT_ID = "${props.getProperty("PREMIUMIZE_CLIENT_ID", "")}"
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/core/build").apply {
            mkdirs()
            resolve("AppVersionConfig.kt").writeText(
                """
                |package com.nuvio.app.core.build
                |
                |object AppVersionConfig {
                |    const val VERSION_NAME = "${appVersionName.get()}"
                |    const val VERSION_CODE = ${appVersionCode.get()}
                |    const val DESKTOP_VERSION_NAME = "${desktopAppVersionName.get()}"
                |    const val DESKTOP_VERSION_CODE = ${desktopAppVersionCode.get()}
                |}
                """.trimMargin()
            )
        }

        outDir.resolve("com/nuvio/app/features/settings").apply {
            mkdirs()
            resolve("CommunityConfig.kt").writeText(
                """
                |package com.nuvio.app.features.settings
                |
                |object CommunityConfig {
                |    const val CONTRIBUTIONS_URL = "${props.getProperty("CONTRIBUTIONS_URL", "")}"
                |    const val SUPPORTERS_WALL_URL = "${props.getProperty("SUPPORTERS_WALL_URL", "https://nuvio.tv/api/supporters/wall")}"
                |    const val DONATIONS_BASE_URL = "${props.getProperty("DONATIONS_BASE_URL", "")}"
                |    const val DONATIONS_DONATE_URL = "${props.getProperty("DONATIONS_DONATE_URL", "")}"
                |}
                """.trimMargin()
            )
        }
    }
}


val generatedRuntimeConfigDir = layout.buildDirectory.dir("generated/runtime-config/kotlin")
val appVersion = Properties().apply {
    rootProject.file("version.properties").inputStream().use(::load)
}
val appVersionNameValue = requireNotNull(appVersion.getProperty("VERSION_NAME"))
val appVersionCodeValue = requireNotNull(appVersion.getProperty("VERSION_CODE")).toInt()
val requestedGradleTasks = gradle.startParameter.taskNames.map { it.substringAfterLast(':').lowercase() }

val runtimeLocalProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use(::load)
    }
}

fun runtimeConfigValue(key: String, fallback: String = ""): String =
    runtimeLocalProperties.getProperty(key)?.trim()?.takeIf { it.isNotBlank() }
        ?: providers.environmentVariable(key).orNull?.trim()?.takeIf { it.isNotBlank() }
        ?: fallback

fun runtimeConfigBoolean(key: String, default: Boolean): Boolean =
    when (runtimeConfigValue(key).lowercase()) {
        "1", "true", "yes", "y", "on" -> true
        "0", "false", "no", "n", "off" -> false
        else -> default
    }

val accountServerDefaults = Properties().apply {
    val file = rootProject.file("composeApp/Configuration/AccountServer.properties")
    if (file.isFile) file.inputStream().use(::load)
}
val defaultAccountServerUrl = runtimeConfigValue(
    "STARLIT_OFFICIAL_SUPABASE_URL",
    accountServerDefaults.getProperty("URL").orEmpty(),
)
val defaultAccountServerKey = runtimeConfigValue(
    "STARLIT_OFFICIAL_SUPABASE_ANON_KEY",
    accountServerDefaults.getProperty("ANON_KEY").orEmpty(),
)
val configuredAccountServerUrl = runtimeConfigValue("NUVIO_SUPABASE_URL", defaultAccountServerUrl)
// A different backend must provide its own key; never pair it with Starlit's key.
val configuredAccountServerKey = runtimeConfigValue(
    "NUVIO_SUPABASE_ANON_KEY",
    if (configuredAccountServerUrl.trimEnd('/').equals(defaultAccountServerUrl.trimEnd('/'), ignoreCase = true)) defaultAccountServerKey else "",
)

val generateRuntimeConfigs = tasks.register<GenerateRuntimeConfigsTask>("generateRuntimeConfigs") {
    outputDir.set(generatedRuntimeConfigDir)
    if (rootProject.file("local.properties").exists()) {
        localPropertiesFile.set(rootProject.layout.projectDirectory.file("local.properties"))
    }
    appVersionName.set(appVersionNameValue)
    appVersionCode.set(appVersionCodeValue)
    desktopAppVersionName.set(appVersionNameValue)
    desktopAppVersionCode.set(appVersionCodeValue)
    starlitServerUrl.set(defaultAccountServerUrl)
    supabaseUrl.set(configuredAccountServerUrl)
    supabaseAnonKey.set(configuredAccountServerKey)
    supabaseFallbackUrl.set(runtimeConfigValue("NUVIO_SUPABASE_FALLBACK_URL"))
    sentryDsn.set(runtimeConfigValue("SENTRY_DSN"))
    sentryDesktopDsn.set(runtimeConfigValue("SENTRY_DESKTOP_DSN"))
    tmdbApiKey.set(runtimeConfigValue("TMDB_API_KEY"))
    traktClientId.set(runtimeConfigValue("TRAKT_CLIENT_ID"))
    // Leave blank until a production HTTPS app/universal link is verified on its domain.
    traktRedirectUri.set(runtimeConfigValue("TRAKT_REDIRECT_URI"))
    simklClientId.set(runtimeConfigValue("SIMKL_CLIENT_ID"))
    simklRedirectUri.set(runtimeConfigValue("SIMKL_REDIRECT_URI", "nuvio://auth/simkl"))
    simklAppName.set(runtimeConfigValue("SIMKL_APP_NAME", "nuvio"))
    mdbListClientId.set(runtimeConfigValue("MDBLIST_CLIENT_ID"))
    sentryEnvironment.set(
        when {
            requestedGradleTasks.any { "benchmark" in it } -> "benchmark"
            requestedGradleTasks.any { "debug" in it } -> "debug"
            else -> "production"
        }
    )
}
