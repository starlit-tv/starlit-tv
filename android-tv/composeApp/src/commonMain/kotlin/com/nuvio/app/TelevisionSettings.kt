package com.nuvio.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.Autorenew
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Extension
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.SystemUpdateAlt
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nuvio.app.core.ui.nuvio
import com.nuvio.app.features.updater.AppUpdaterPlatform
import nuvio.composeapp.generated.resources.*
import org.jetbrains.compose.resources.stringResource

private const val Columns = 3

private class SettingsTile(
    val icon: ImageVector,
    val title: String,
    val description: String,
    val checked: Boolean? = null,
    val onClick: () -> Unit,
)

@Composable
internal fun TelevisionSettings(actions: AppTabActions, focus: TelevisionPageFocus, onAllSettings: () -> Unit) {
    var updatesAutomatically by remember { mutableStateOf(AppUpdaterPlatform.isAutomaticUpdateEnabled()) }
    val tiles = buildList {
        add(SettingsTile(Icons.Rounded.AccountCircle, stringResource(Res.string.tv_settings_account), stringResource(Res.string.tv_settings_account_desc), onClick = actions.onAccountSettingsClick))
        add(SettingsTile(Icons.Rounded.Extension, stringResource(Res.string.tv_settings_addons), stringResource(Res.string.tv_settings_addons_desc), onClick = actions.onAddonsSettingsClick))
        actions.onSwitchProfile?.let { switchProfile ->
            add(SettingsTile(Icons.Rounded.Group, stringResource(Res.string.tv_settings_switch_profile), stringResource(Res.string.tv_settings_switch_profile_desc), onClick = switchProfile))
        }
        add(SettingsTile(Icons.Rounded.Description, stringResource(Res.string.tv_settings_details), stringResource(Res.string.tv_settings_details_desc), onClick = actions.onMetaScreenSettingsClick))
        add(SettingsTile(Icons.Rounded.PlayCircle, stringResource(Res.string.tv_settings_continue_watching), stringResource(Res.string.tv_settings_continue_watching_desc), onClick = actions.onContinueWatchingSettingsClick))
        add(SettingsTile(Icons.Rounded.Download, stringResource(Res.string.tv_settings_downloads), stringResource(Res.string.tv_settings_downloads_desc), onClick = actions.onDownloadsClick))
        add(SettingsTile(Icons.Rounded.Tune, stringResource(Res.string.tv_settings_all), stringResource(Res.string.tv_settings_all_desc), onClick = onAllSettings))
        actions.onCheckForUpdatesClick?.let { checkForUpdates ->
            add(SettingsTile(Icons.Rounded.SystemUpdateAlt, stringResource(Res.string.compose_settings_root_check_updates_title), "Starlit TV ${AppUpdaterPlatform.currentVersionName}", onClick = checkForUpdates))
        }
        val setAutomaticUpdates = actions.onAutomaticUpdatesChange
        if (AppUpdaterPlatform.supportsAutomaticUpdates && setAutomaticUpdates != null) {
            add(
                SettingsTile(
                    Icons.Rounded.Autorenew,
                    stringResource(Res.string.tv_settings_automatic_updates),
                    stringResource(Res.string.tv_settings_automatic_updates_desc),
                    checked = updatesAutomatically,
                ) {
                    updatesAutomatically = !updatesAutomatically
                    setAutomaticUpdates(updatesAutomatically)
                },
            )
        }
        add(SettingsTile(Icons.Rounded.Info, stringResource(Res.string.tv_settings_licenses), stringResource(Res.string.tv_settings_licenses_desc), onClick = actions.onLicensesAttributionsSettingsClick))
    }
    focus.StartWhen(true)
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .padding(start = TvPageStart, end = TvPageEnd, top = 34.dp, bottom = 40.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Text(
            stringResource(Res.string.compose_nav_settings),
            modifier = Modifier.padding(bottom = 6.dp),
            color = MaterialTheme.nuvio.colors.textPrimary,
            fontSize = 30.sp,
            fontWeight = FontWeight.Bold,
        )
        tiles.chunked(Columns).forEachIndexed { row, rowTiles ->
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                rowTiles.forEachIndexed { column, tile ->
                    val card = "settings-${row * Columns + column}"
                    SettingsTileCard(
                        tile = tile,
                        modifier = Modifier.weight(1f)
                            .then(if (row == 0 && column == 0) focus.startModifier else Modifier)
                            .then(focus.modifierFor(card)),
                        onClick = {
                            if (tile.checked == null) focus.onOpened(card)
                            tile.onClick()
                        },
                    )
                }
                repeat(Columns - rowTiles.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun SettingsTileCard(tile: SettingsTile, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.nuvio.colors
    var focused by remember { mutableStateOf(false) }
    Column(
        modifier = modifier
            .height(112.dp)
            .onFocusChanged { focused = it.isFocused }
            .clip(RoundedCornerShape(16.dp))
            .background(colors.textPrimary.copy(alpha = if (focused) 0.16f else 0.07f))
            .clickable(onClick = onClick)
            .semantics {
                tile.checked?.let {
                    role = Role.Switch
                    toggleableState = ToggleableState(it)
                }
            }
            .padding(16.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(colors.accent.copy(alpha = 0.18f)),
                contentAlignment = Alignment.Center,
            ) { Icon(tile.icon, contentDescription = null, tint = colors.accent, modifier = Modifier.size(20.dp)) }
            Spacer(Modifier.weight(1f))
            tile.checked?.let { checked ->
                Switch(
                    checked = checked,
                    onCheckedChange = null,
                    colors = SwitchDefaults.colors(checkedTrackColor = colors.accent, checkedThumbColor = colors.onAccent),
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(tile.title, color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(tile.description, color = colors.textSecondary, fontSize = 12.sp, lineHeight = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Leads from the full settings back to the tiles. */
@Composable
internal fun TelevisionSettingsReturn(onClick: () -> Unit) {
    val colors = MaterialTheme.nuvio.colors
    Row(
        modifier = Modifier.padding(start = 20.dp, top = 26.dp, bottom = 6.dp)
            .heightIn(min = 40.dp)
            .clip(RoundedCornerShape(20.dp))
            .background(colors.textPrimary.copy(alpha = 0.1f))
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, tint = colors.textPrimary, modifier = Modifier.size(18.dp))
        Text(stringResource(Res.string.tv_quick_settings_return_desc), color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
    }
}
