# Nord Browser

Nord is a personal fork of [Floorp Browser](https://github.com/Floorp-Projects/Floorp),
which is based on Mozilla Firefox. It keeps Floorp's feature layer and the
prebuilt Floorp Runtime (`floorp-runtime`, unchanged) and applies its own
name, icon and branding on top.

<div align="center">
  <img src="branding/nord/logos/Nord_Logo_B_Light.svg" alt="Nord logo" width="150" height="150">
</div>

## Status

Nord is a work in progress and a personal project. There are no official
downloads, installers, package-manager entries or update channels yet:
anything that previously pointed at Floorp's website, releases, winget /
Scoop / Homebrew / Flatpak / AUR packages or sponsors was inherited from
upstream and has been removed rather than rebranded.

Automatic updates are disabled by default (`app.update.auto` and
`app.update.service.enabled` in `static/gecko/pref/override.ini`) so a Nord
build never updates itself into a Floorp build. To ship updates later, set
up a Nord update channel (MAR signing keys plus an update host), point the
update prefs at it and re-enable those prefs.

## Build from source

Nord's dev workflow is orchestrated by `feles-build` (a Deno task). It
downloads a prebuilt Floorp Runtime for your platform and builds Nord's
assets on top of it; it does not compile Firefox from source.

```sh
deno install --allow-scripts   # Install dependencies
deno task feles-build dev      # Dev mode with HMR
deno task feles-build stage    # Production assets, browser in dev mode
```

See the [repository documentation](docs/README.md) for architecture,
tests and feature-specific guides. The upstream
[Floorp building guide](https://docs.floorp.app/docs/building/) describes
the same `feles-build` workflow Nord inherits.

## Contributing

Please check [`CONTRIBUTING.md`](.github/CONTRIBUTING.md). Bugs specific to
Nord belong in [this repository's issues](https://github.com/oarsc/nord/issues);
bugs that also happen in Floorp or Firefox belong upstream.

## License

[Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/)

- Floorp's name is a registered trademark of Floorp's developer, and
  Floorp's logo is protected by copyright. Nord is an independent fork of
  Floorp Browser and is not affiliated with Floorp's developers (Ablaze).
- Nord Browser is based on Mozilla Firefox. Nord Browser is not affiliated
  with Mozilla & Mozilla Firefox.
- Nord uses Mozilla Firefox's source code and other open-source projects.

### License notices

Nord utilizes various open-source projects, including:

- [Mozilla Firefox](https://www.mozilla.org/en-US/firefox/new/) —
  [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/), Mozilla & Contributors
- [Noraneko](https://github.com/nyanrus/noraneko-runtime) (testhead of
  Floorp 12) — [MPL 2.0](https://github.com/nyanrus/noraneko-runtime/blob/main/LICENSE),
  author [NyanRus](https://github.com/nyanrus)
- [Firefox UI FIX (Lepton)](https://github.com/black7375/Firefox-UI-Fix) —
  [MPL 2.0](https://github.com/black7375/Firefox-UI-Fix/blob/master/LICENSE),
  author [black7375](https://github.com/black7375)
- userChromeCSS Loader — MIT
- [Paxmod](https://github.com/numirias/paxmod) —
  [MIT](https://github.com/numirias/paxmod/blob/master/LICENSE),
  author [numirias](https://github.com/numirias/)
- [Fushra Pulse](https://pulsebrowser.app/) —
  [MPL 2.0](https://github.com/pulse-browser/browser/blob/main/LICENSE),
  author [Fushra](https://github.com/Fushra)
