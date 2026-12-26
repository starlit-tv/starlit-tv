package com.nuvio.app.features.updater

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.nuvio.app.core.ui.DialogButton
import com.nuvio.app.core.ui.DialogButtonStyle
import com.nuvio.app.core.ui.DialogButtons
import com.nuvio.app.core.ui.DialogSurface
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.core.ui.requestFocusWhenPlaced
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.action_later
import nuvio.composeapp.generated.resources.updates_title_available
import org.jetbrains.compose.resources.stringResource

private const val ReleaseNotesLines = 6

/** The update offer as a question the remote can answer; a banner above the page is out of its reach. */
@Composable
internal fun TelevisionUpdateDialog(
    state: AppUpdaterUiState,
    update: AppUpdate,
    primaryAction: UpdateAction?,
    onDismiss: () -> Unit,
) {
    val colors = MaterialTheme.nuvio.colors
    val primaryFocus = remember { FocusRequester() }
    LaunchedEffect(primaryAction?.label) { if (primaryAction != null) primaryFocus.requestFocusWhenPlaced() }
    DialogSurface(onDismissRequest = onDismiss, title = stringResource(Res.string.updates_title_available)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            VersionPill(update.tag)
            updateStatusText(state, update)?.let { status ->
                Text(
                    text = status,
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (state.errorMessage != null) colors.danger else colors.textSecondary,
                )
            }
        }
        if (state.isDownloading) {
            LinearProgressIndicator(
                progress = { state.downloadProgress ?: 0f },
                modifier = Modifier.fillMaxWidth(),
                color = colors.accent,
                trackColor = colors.accent.copy(alpha = 0.2f),
            )
        }
        plainReleaseNotes(update.notes).takeIf(String::isNotBlank)?.let { notes ->
            Text(
                text = notes,
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
                maxLines = ReleaseNotesLines,
                overflow = TextOverflow.Ellipsis,
            )
        }
        DialogButtons {
            DialogButton(text = stringResource(Res.string.action_later), onClick = onDismiss)
            primaryAction?.let { action ->
                DialogButton(
                    text = action.label,
                    onClick = action.onClick,
                    modifier = Modifier.focusRequester(primaryFocus),
                    style = DialogButtonStyle.Primary,
                    enabled = action.enabled,
                )
            }
        }
    }
}

/** Release notes are written in Markdown; a few lines of them read better without its marks. */
internal fun plainReleaseNotes(markdown: String): String =
    markdown.lineSequence()
        .map { line -> line.trim().trimStart('#').replace("**", "").replace("`", "").trim() }
        .map { line -> if (line.startsWith("- ") || line.startsWith("* ")) "• ${line.drop(2)}" else line }
        .filter(String::isNotEmpty)
        .joinToString("\n")
