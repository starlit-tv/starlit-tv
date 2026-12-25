import org.gradle.api.tasks.Sync
import org.gradle.api.tasks.testing.Test
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.tasks.KotlinCompilationTask
import java.util.UUID

plugins {
    alias(libs.plugins.kotlinMultiplatform)
    alias(libs.plugins.androidKotlinMultiplatformLibrary)
    alias(libs.plugins.composeMultiplatform)
    alias(libs.plugins.composeCompiler)
    alias(libs.plugins.kotlinxSerialization)
}


apply(from = "runtime-config.gradle.kts")
val generatedRuntimeConfigDir = layout.buildDirectory.dir("generated/runtime-config/kotlin")
require(providers.gradleProperty("nuvio.android.distribution").get() == "full") {
    "The standalone TV package requires the full streaming engine."
}
tasks.withType<KotlinCompilationTask<*>>().configureEach {
    dependsOn("generateRuntimeConfigs")
}
kotlin {
    android {
        namespace = "com.nuvio.app"
        compileSdk {
            version = release(libs.versions.android.compileSdk.get().toInt()) {
                minorApiLevel = libs.versions.android.compileSdkMinor.get().toInt()
            }
        }
        minSdk = libs.versions.android.minSdk.get().toInt()
        androidResources.enable = true
        withHostTest { isIncludeAndroidResources = true }

        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_11)
        }
    }

    sourceSets {
        val commonMain by getting {
            kotlin.srcDir(generatedRuntimeConfigDir)
        }
        androidMain {
            kotlin.srcDir("src/jvmSharedMain/kotlin")
            kotlin.srcDir("src/androidFull/kotlin")
            kotlin.srcDir("src/fullCommonMain/kotlin")

            dependencies {
                implementation(libs.compose.uiToolingPreview)
                implementation(libs.androidx.appcompat)
                implementation(libs.androidx.activity.compose)
                implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
                // Encodes the TV/phone sign-in QR code (desktop already ships the same encoder).
                implementation("com.google.zxing:core:3.5.4")
                implementation("com.google.android.gms:play-services-cast-framework:23.0.0")
                implementation(libs.androidx.credentials.core)
                implementation(libs.androidx.credentials.play.services.auth)
                implementation(libs.androidx.core.splashscreen)
                implementation(libs.androidx.work.runtime)
                implementation(libs.coil.gif)
                implementation("androidx.recyclerview:recyclerview:1.4.0")
                implementation("com.squareup.okhttp3:okhttp:4.12.0")
                implementation("com.google.code.gson:gson:2.11.0")
                implementation("io.github.peerless2012:ass-media:0.5.1")
                implementation("io.github.peerless2012:ass-kt:0.5.1")
                implementation(libs.ktor.client.okhttp)
                implementation(libs.sentry.android)
                implementation(libs.androidx.media3.exoplayer.hls)
                implementation(libs.androidx.media3.exoplayer.dash)
                implementation(libs.androidx.media3.exoplayer.smoothstreaming)
                implementation(libs.androidx.media3.exoplayer.rtsp)
                implementation(libs.androidx.media3.datasource)
                implementation(libs.androidx.media3.datasource.okhttp)
                implementation(libs.androidx.media3.decoder)
                implementation(libs.androidx.media3.session)
                implementation(libs.androidx.media3.common)
                implementation(libs.androidx.media3.container)
                implementation(libs.androidx.media3.extractor)
                implementation(libs.mpv.android.lib)
                implementation(fileTree(mapOf("dir" to "libs", "include" to listOf("lib-*.aar"))))
                implementation(files("libs/quickjs-kt-android-1.0.5-nuvio.aar"))
                implementation(libs.ksoup)
            }
        }
        val androidHostTest by getting {
            kotlin.srcDir("src/jvmSharedTest/kotlin")
            dependencies {
                implementation("org.robolectric:robolectric:4.16")
                implementation("androidx.compose.ui:ui-test-junit4:${libs.versions.composeMultiplatform.get()}")
                implementation("androidx.compose.ui:ui-test-manifest:${libs.versions.composeMultiplatform.get()}")
                implementation("androidx.work:work-testing:${libs.versions.androidx.work.get()}")
                implementation("com.squareup.okhttp3:mockwebserver:5.3.2")
            }
            kotlin.srcDir("src/androidFullHostTest/kotlin")
        }
        commonMain.dependencies {
            implementation("io.coil-kt.coil3:coil-compose:${libs.versions.coil.get()}") {
                exclude(group = "org.jetbrains.skiko", module = "skiko")
            }
            implementation("io.coil-kt.coil3:coil-network-ktor3:${libs.versions.coil.get()}") {
                exclude(group = "org.jetbrains.skiko", module = "skiko")
            }
            implementation("io.coil-kt.coil3:coil-network-cache-control:${libs.versions.coil.get()}") {
                exclude(group = "org.jetbrains.skiko", module = "skiko")
            }
            implementation("io.coil-kt.coil3:coil-svg:${libs.versions.coil.get()}") {
                exclude(group = "org.jetbrains.skiko", module = "skiko")
            }
            implementation("dev.chrisbanes.haze:haze:1.7.2")
            implementation(libs.compose.runtime)
            implementation(libs.compose.foundation)
            implementation(libs.compose.material3)
            implementation(libs.compose.materialRipple)
            implementation(compose.materialIconsExtended)
            implementation(libs.compose.ui)
            implementation(libs.compose.components.resources)
            implementation(libs.compose.uiToolingPreview)
            implementation(libs.androidx.lifecycle.viewmodelCompose)
            implementation(libs.androidx.lifecycle.runtimeCompose)
            implementation(libs.androidx.savedstate)
            implementation(libs.androidx.savedstate.compose)
            implementation(libs.kotlinx.coroutines.core)
            implementation(libs.kotlinx.serialization.json)
            implementation(libs.kotlinx.atomicfu)
            implementation(libs.kmpalette.core)
            implementation(libs.androidx.navigation3.ui)
            implementation(libs.kermit)
            implementation(libs.supabase.postgrest)
            implementation(libs.supabase.auth)
            implementation(libs.supabase.functions)
            implementation(libs.supabase.storage)
            implementation(libs.reorderable)
        }
        commonTest.dependencies {
            implementation(libs.kotlin.test)
            implementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:${libs.versions.kotlinx.coroutines.get()}")
        }
    }
}

// Keep the installed changelog in sync with the release workflow's single source of notes.
val bundleReleaseNotes = tasks.register<Sync>("bundleReleaseNotes") {
    // customDirectory replaces the default directory, so retain all existing app resources too.
    from(layout.projectDirectory.dir("src/commonMain/composeResources"))
    from(rootProject.layout.projectDirectory.file("docs/RELEASE-NOTES.md")) { into("files") }
    into(layout.buildDirectory.dir("generated/changelogResources"))
}

compose.resources {
    // Preserve the imported resource API and asset namespace, independent of the new root project name.
    packageOfResClass = "nuvio.composeapp.generated.resources"
    customDirectory(
        sourceSetName = "commonMain",
        directoryProvider = bundleReleaseNotes.map { layout.buildDirectory.dir("generated/changelogResources").get() },
    )
}

tasks.withType<Test>().configureEach {
    // Robolectric runtime JAR downloads from repo1.maven.org are rate-limited on hosted CI.
    systemProperty("robolectric.dependency.repo.url", "https://repo.maven.apache.org/maven2")
    // CI verifies the exact instrumented framework JARs before starting the tests.
    // Robolectric's local resolver then fails closed rather than downloading a missing SDK.
    providers.environmentVariable("STARLIT_ROBOLECTRIC_SDK_DIR").orNull?.let {
        systemProperty("robolectric.dependency.dir", it)
        systemProperty("robolectric.offline", "true")
        systemProperty("robolectric.usePreinstrumentedJars", "true")
    }
    // Desktop tests mutate account/download preferences. A fixed test-data
    // directory leaks fixtures into later runs and makes repeat executions fail.
    // Allocate a fresh task-owned directory before launching each test worker;
    // never point account-cleanup tests at the normal user profile.
    doFirst {
        val isolatedDataDir = temporaryDir.resolve("app-data-${UUID.randomUUID()}")
        check(isolatedDataDir.mkdirs() || isolatedDataDir.isDirectory) {
            "Unable to create isolated desktop test storage"
        }
        systemProperty("nuvio.dataDir", isolatedDataDir.absolutePath)
    }
    systemProperty("nuvio.airingSmoke", providers.gradleProperty("nuvio.airingSmoke").orElse("false").get())
    systemProperty("nuvio.updateSmoke", providers.gradleProperty("nuvio.updateSmoke").orElse("false").get())
}

// Use the original patched ExoPlayer and UI AARs instead of their Maven counterparts.
// Keep the other Media3 modules (protocols, extractors, session, etc.) as declared above.
configurations.all {
    exclude(group = "androidx.media3", module = "media3-exoplayer")
    exclude(group = "androidx.media3", module = "media3-ui")
}
