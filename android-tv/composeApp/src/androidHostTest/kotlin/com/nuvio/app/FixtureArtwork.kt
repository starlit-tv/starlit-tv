package com.nuvio.app

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import kotlin.math.PI
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

/** A made-up landscape as a PNG file, so that captures show pages the way artwork fills them. */
internal fun fixtureArtwork(seed: Int, width: Int, height: Int): ByteArray {
    val random = Random(seed)
    val hue = random.nextFloat()
    val sunX = width * (0.45f + random.nextFloat() * 0.4f)
    val sunY = height * 0.36f
    val sunRadius = height * 0.11f
    val phases = List(4) { random.nextFloat() * 2 * PI.toFloat() }
    return png(width, height) { x, y ->
        val ridge = phases.indices.lastOrNull { layer ->
            val wave = sin(x.toFloat() / width * (6f + layer * 3f) + phases[layer]) * 0.6f +
                sin(x.toFloat() / width * (17f + layer * 5f) + phases[layer] * 2) * 0.4f
            y > height * (0.56f + layer * 0.11f - wave * 0.06f)
        }
        when {
            ridge != null -> rgb(hue + 0.55f, 0.55f, 0.42f - ridge * 0.09f)
            hypot(x - sunX, y - sunY) < sunRadius -> rgb(hue + 0.12f, 0.25f, 1f)
            else -> rgb(hue + 0.1f * y / height, 0.7f - 0.25f * y / height, 0.4f + 0.55f * y / height)
        }
    }
}

private fun rgb(hue: Float, saturation: Float, value: Float): Int {
    fun channel(offset: Float): Int {
        val k = (offset + hue * 6f) % 6f
        return ((value - value * saturation * minOf(k, 4f - k, 1f).coerceAtLeast(0f)) * 255f).toInt()
    }
    return (channel(5f) shl 16) or (channel(3f) shl 8) or channel(1f)
}

private fun png(width: Int, height: Int, color: (x: Int, y: Int) -> Int): ByteArray {
    val rows = ByteArrayOutputStream()
    DeflaterOutputStream(rows, Deflater(Deflater.BEST_SPEED)).use { out ->
        val row = ByteArray(1 + width * 3)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val pixel = color(x, y)
                row[1 + x * 3] = (pixel shr 16).toByte()
                row[2 + x * 3] = (pixel shr 8).toByte()
                row[3 + x * 3] = pixel.toByte()
            }
            out.write(row)
        }
    }
    val file = ByteArrayOutputStream()
    val out = DataOutputStream(file)
    out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
    fun chunk(type: String, body: ByteArray) {
        val typed = type.encodeToByteArray() + body
        out.writeInt(body.size)
        out.write(typed)
        out.writeInt(CRC32().apply { update(typed) }.value.toInt())
    }
    val header = ByteArrayOutputStream()
    DataOutputStream(header).run {
        writeInt(width)
        writeInt(height)
        // Eight bits per channel, RGB, default compression and filter, not interlaced.
        write(byteArrayOf(8, 2, 0, 0, 0))
    }
    chunk("IHDR", header.toByteArray())
    chunk("IDAT", rows.toByteArray())
    chunk("IEND", ByteArray(0))
    return file.toByteArray()
}
