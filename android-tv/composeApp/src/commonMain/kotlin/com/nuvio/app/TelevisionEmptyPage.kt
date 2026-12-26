package com.nuvio.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nuvio.app.core.ui.nuvio

/** A page without rows says why, and offers the way out of it. */
@Composable
internal fun TelevisionEmptyPage(text: String, loading: Boolean, actionLabel: String, onAction: () -> Unit) {
    val colors = MaterialTheme.nuvio.colors
    Box(Modifier.fillMaxSize()) {
        if (loading) {
            Column(Modifier.align(Alignment.BottomStart).padding(bottom = 40.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                Text(text, color = colors.textSecondary, fontSize = 16.sp, modifier = Modifier.padding(start = TvPageStart))
                TelevisionRowSkeleton()
            }
            return@Box
        }
        Column(
            modifier = Modifier.align(Alignment.Center).padding(start = TvRailWidth).widthIn(max = 460.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            Text(text, color = colors.textPrimary, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center)
            Text(
                text = actionLabel,
                color = colors.onAccent,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(colors.accent).clickable(onClick = onAction)
                    .padding(horizontal = 24.dp, vertical = 12.dp),
            )
        }
    }
}
