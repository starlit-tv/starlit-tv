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

If a marker is absent, try another release of the episode or retry playback
later. Some titles have no provider data or usable named chapters. The TV
client does not perform audio or video fingerprinting.
