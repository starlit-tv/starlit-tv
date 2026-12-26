## Starlit 1.34.1

- Move the dedicated Android TV / Google TV app into the standalone TV repository.
- See where you are: every screen, menu and dialog now draws a bright outline around whatever the remote is on.
- Brighter text, outlines and cards for television screens, and visible menu icons.
- The profile picker starts with a profile highlighted, and Back returns you to the poster you opened.
- Film and series pages use a wide television layout instead of the phone one, and open with Play selected. Sources open on the first playable one.
- Opening a profile can no longer run twice at once or get stuck; if it fails, you return to the picker with a message.
- A wrong PIN leaves the remote on the keypad so you can try again.
- New home, search, library and settings: large artwork and details for the focused title, a slim menu that opens when you reach it, and clean posters.
- Home has a Continue watching row, and "View All" at the end of long rows.
- The app updates itself from its GitHub releases. You can turn this off in Settings.
- Rows, add-ons and pages you have opened before appear at once and refresh in the background.
- Details, and the sources behind Play, are requested ahead of time while the remote rests on them.
- Torrents: while the remote rests on a source, the app finds its peers and fetches the first few megabytes, so playback starts from what is already there. Playback also begins with a shorter buffer.
- Film, series and source pages show their artwork, buttons say what they do, and the list of sources starts higher on the screen.
- Preserve the existing app ID, TV navigation, account and playback implementation.
- Independent Android TV developer preview; Samsung Tizen and LG webOS clients are unchanged.
- TV hardware acceptance is still required before a stable release.
