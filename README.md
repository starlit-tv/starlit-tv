# Starlit TV

Standalone Starlit clients for Samsung Tizen and LG webOS, including the
cross-platform TV installer and phone-setup service.

Open the episode calendar from Library to browse dated episodes of saved and
recently watched series in month or agenda view.

- [Developer releases](https://github.com/starlit-tv/starlit-tv/releases)
- [Samsung Tizen build and installation](tizen/docs/INSTALL.md)
- [LG webOS build and installation](tizen/docs/WEBOS.md)
- [TV installer](tv-installer/README.md)
- [Developer preview status and migration](docs/TV-DEVELOPER-PREVIEW-NOTICE.md)

## Release policy

TV versioning is independent of the native Android and desktop clients.
Version 2.0.0 starts the standalone release line. Push a reviewed, matching
version tag (vMAJOR.MINOR.PATCH) to run the independent release workflow.
It publishes only a labeled tv-preview-vMAJOR.MINOR.PATCH prerelease after
all platform builds and checks pass. Physical device acceptance remains
a separate requirement for stable publication.

The app IDs and signing requirements are unchanged. Existing 1.x devices
need a one-time in-place update from this repository. Keep the existing
certificate and application data; do not uninstall to change repositories.

This project was separated from the public Starlit repository at commit
[2a031634](https://github.com/Beelzebub2/starlit/commit/2a031634d8ff351bb85d0c9a7c3282a0e8518ec3).
Earlier development history remains available there. See [LICENSE](LICENSE)
and the existing third-party notices.
