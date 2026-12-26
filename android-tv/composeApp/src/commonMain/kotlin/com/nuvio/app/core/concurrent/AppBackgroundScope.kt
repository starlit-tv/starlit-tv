package com.nuvio.app.core.concurrent

import co.touchlab.kermit.Logger
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

private val log = Logger.withTag("BackgroundWork")

/**
 * Android ends the process when a coroutine fails without a handler. Repositories refresh, sync and
 * cache in the background, and one of those jobs failing must not close the app on the viewer.
 */
internal val backgroundFailureHandler = CoroutineExceptionHandler { _, error ->
    log.e(error) { "Background work failed" }
}

/** Long-lived scope for repository work: one failed job neither cancels its siblings nor the app. */
internal fun appBackgroundScope(dispatcher: CoroutineDispatcher = Dispatchers.Default): CoroutineScope =
    CoroutineScope(SupervisorJob() + dispatcher + backgroundFailureHandler)
