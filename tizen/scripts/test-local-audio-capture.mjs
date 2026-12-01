import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

export async function verifyLocalAudioCapture(browser) {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../js/core/player/localAudioCapture.js", import.meta.url))],
    bundle: true, write: false, format: "iife", globalName: "__audioTap", target: "chrome56"
  });
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.setContent("<html><body></body></html>");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      // Generated PCM, never a real user's media. Different notes prove that
      // the analyser receives decoded audio rather than a constant zero signal.
      const sampleRate = 16000, count = sampleRate * 6;
      const buffer = new ArrayBuffer(44 + count * 2);
      const view = new DataView(buffer);
      const ascii = (offset, value) => [...value].forEach((letter, index) => view.setUint8(offset + index, letter.charCodeAt(0)));
      ascii(0, "RIFF"); view.setUint32(4, buffer.byteLength - 8, true);
      ascii(8, "WAVE"); ascii(12, "fmt "); view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      ascii(36, "data"); view.setUint32(40, count * 2, true);
      for (let i = 0; i < count; i++) {
        const time = i / sampleRate;
        const hz = [220, 990, 330, 1800, 440, 660][Math.floor(time)];
        const signal = Math.sin(2 * Math.PI * hz * time) + 0.3 * Math.sin(4 * Math.PI * hz * time);
        view.setInt16(44 + i * 2, Math.round(10000 * signal), true);
      }
      const url = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
      const video = document.createElement("video");
      document.body.appendChild(video);
      video.src = url;
      video.volume = 0.15;
      let tap;
      try {
        await video.play();
        tap = window.__audioTap.openPlaybackAudioTap(video);
        if (!tap) throw new Error("Independent HTML capture stream unavailable");
        const signatures = [];
        for (let tick = 0; tick < 14; tick++) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          const signature = tap.read();
          if (signature) signatures.push(signature);
        }
        const beforeClose = video.currentTime;
        const active = tap.current() && tap.audible();
        tap.close();
        await new Promise((resolve) => setTimeout(resolve, 350));
        const varied = signatures.some((left, index) => index > 0 &&
          left.reduce((sum, value, band) => sum + value * signatures[index - 1][band], 0) < 0.88);
        return { count: signatures.length, varied, active, stopped: !tap.current(),
          continued: video.currentTime > beforeClose && !video.paused, volume: video.volume, muted: video.muted };
      } finally {
        tap?.close();
        video.pause();
        video.remove();
        URL.revokeObjectURL(url);
      }
    });
    assert(result.count >= 6, "Real HTML media must expose decoded, non-silent audio");
    assert(result.varied && result.active && result.stopped, "The independent tap must observe varied audio and release its tracks");
    assert(result.continued && result.volume === 0.15 && !result.muted, "Stopping observation must leave playback and volume unchanged");
    console.log("Generated HTML audio capture PASS:", JSON.stringify(result));
    return result;
  } finally {
    await context.close();
  }
}
