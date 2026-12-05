// Match the playback HTTP client's first-byte allowance for slow HLS sources.
// Keep the existing playlist retry policy and outer startup watchdog separate.
const FIRST_BYTE_MS = 15_000;

export function hlsLoadPolicy() {
  const policy = (firstByte, total, timeouts, errors, maxRetryDelayMs) => ({
    default: {
      maxTimeToFirstByteMs: firstByte,
      maxLoadTimeMs: total,
      timeoutRetry: { maxNumRetry: timeouts, retryDelayMs: 0, maxRetryDelayMs: 0 },
      errorRetry: { maxNumRetry: errors, retryDelayMs: 1000, maxRetryDelayMs }
    }
  });
  return {
    manifestLoadPolicy: policy(60_000, 60_000, 2, 1, 8000),
    fragLoadPolicy: policy(FIRST_BYTE_MS, 120_000, 4, 6, 8000),
    keyLoadPolicy: policy(FIRST_BYTE_MS, 20_000, 2, 2, 8000)
  };
}
