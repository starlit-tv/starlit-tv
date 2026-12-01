# Skip markers on TV

The Tizen and webOS player can identify openings, recaps and credits from named
chapters in a playable file and supported online metadata sources. Enable the
existing skip-intro setting to use these markers. Automatic skipping still
requires the corresponding automatic-skip setting.

## How the player chooses a marker

- Named chapters describe the current file and take priority.
- For anime openings, Anime-Skip and AniSkip take priority over title metadata.
  For other segments, IntroDB takes priority, followed by Anime-Skip and AniSkip.
  TheIntroDB supplies a fallback for each segment.
- An available candidate is checked against the actual duration before selection.
  Candidates with a declared edition duration more than three seconds away
  from the active file are rejected. An incompatible primary marker does not
  prevent a compatible fallback from being used.
- AniSkip receives the actual episode runtime. A wildcard lookup can supply a
  fallback only when its result includes a compatible episode length.
- Canonical episode IDs take precedence over ambiguous add-on metadata.
  Ambiguous anime season and episode mappings are not guessed.

## When a marker is missing

An opening or recap can appear as soon as its provider responds and the active
file duration is available. The player waits for the relevant lookups before
offering credit skips, because another source may identify a post-credit scene.

Transient network failures are retried up to three attempts per source/duration
lookup, with a ten-second provider retry interval and a five-second chapter
retry interval. Successful provider results are retained for up to 30 minutes;
confirmed empty results expire sooner. An unsupported chapter format is not
repeatedly probed. A new source or episode starts a fresh playback selection.

An open-ended online credits marker is not a safe skip target: the player
requires an explicit end. A post-credit scene with a known start but unknown end
protects the remaining playback. Confirmed scene markers constrain credit skips;
automatic advance also waits through known scenes and an unclassified tail
after a finite outro. These rules cannot verify an unmarked edition or discover
an entirely undocumented scene from video content.

### Local audio fallback

When skip markers are enabled, compatible HTML playback can observe its
already-decoded audio through an independent capture stream and Web Audio
analyser. It does not modify the audible playback graph, seek to analyse
audio, download another copy, or send audio or fingerprints to any service.
The first and last four minutes (or one third of a shorter episode) are
the only analysis windows. Movies, live/DRM playback, and episodes shorter
than two minutes are excluded.

Play roughly the first 20 uninterrupted seconds of marked openings or
endings on at least two nearby episodes in the same season, using the same
audio track selection. A named chapter or a provider marker with a matching
declared runtime can seed each reference. A later episode with missing
markers may show a skip button after at least 12 continuous seconds of
matching audio if two distinct references agree on the alignment and length. The result
is a conservative prediction of the remaining segment, so it leaves an
eight-second margin, never overrides trusted markers or known scenes,
and is **manual only**, even with automatic skipping enabled. It cannot
trigger early automatic advance. New or edited openings, ambiguous
matches, different language tracks, skipped reference audio, or
unmarked seasons may produce no suggestion.

At most 12 compact references stay in memory while the app runs; nothing
is written to disk or synced. They are cleared on profile/account changes
or when skip markers are disabled. The active observation closes on
source/track changes, pause, seek, route cleanup or a failed audio probe.
Unsupported, muted, or cross-origin restricted capture fails closed.

Samsung AVPlay and native playback pipelines without accessible
`captureStream`/Web Audio do not expose decoded audio to the web app.
The local fallback is unavailable on those paths, including TV models
whose browsers omit the necessary APIs. Existing chapter and provider
markers still work. The phone setup relay does not exchange source
identifiers, audio fingerprints, or detected markers; the app cannot
prove that a paired phone is analysing the same edition and audio track.
Chromium capture is tested with generated audio; physical Tizen and webOS
capture support requires verification on each device.

If a marker is absent, try another release of the episode or retry playback
later. Some titles have no provider data or usable named chapters.
