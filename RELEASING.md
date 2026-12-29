# Releasing

This file is self-sufficient: it holds what anyone needs to build, release and download this repository. The maintainers also follow an internal release guideline shared by all Sidevoice repositories ([releasing guideline](https://github.com/sidevoice/.github-private/blob/main/docs/releasing.md), maintainers only; nothing here depends on it).

One version for the whole web, tagged `vX.Y.Z`. It lives in the root `package.json`, the two workspaces'
`package.json` (`apps/web`, `packages/protocol`), the web's pin of
`@sidevoice/protocol`, and `package-lock.json`; release-please moves them together (`release-please-config.json`).
Never edit them by hand.

## What each act means

| Act | Who | What happens |
|---|---|---|
| Open / update a PR | anyone | `ci`: the build, the tests, the release packaging (`node scripts/release.mjs dist`) and the container image for both platforms, publishing nothing. **PR title is a conventional commit**. |
| Squash-merge into `main` | reviewer | The PR title becomes the commit. `release` runs: the build, the tests and the packaging again, then it attests the tarball, attaches it to the `nightly` pre-release, reads it back, verifies it and publishes, and pushes the container image as `:nightly`. release-please opens or updates the **release PR** ("chore(main): release X.Y.Z"). Nothing versioned is published. |
| Merge the release PR | a maintainer | **This is the release.** release-please tags `vX.Y.Z` and creates a draft GitHub Release whose notes are that version's changelog; `release` runs from the tag, attaches and verifies the assets, publishes the Release, and pushes the container image as `:vX.Y.Z` and `:latest`. |

Everything besides the GitHub steps is code in `scripts/release.mjs` (`dist | publish`): after `npm run build`,
`node scripts/release.mjs dist` gives on any machine the tarball a release publishes, packaged and checked the same
way (it needs GNU `tar`). The Node.js version CI uses is pinned in `.github/actions/setup`.

Assets of a release:

- `sidevoice-web-X.Y.Z.tar.gz` (on the nightly, `sidevoice-web-nightly.tar.gz`, a fixed name whose download URL
  never changes): the static site, in the layout `scripts/assemble-static-web.mjs` makes, at the root
  of the archive: `index.html` (redirects to `/voice/`), `voice/` (the page, with an empty `target.js` for whoever
  serves it to fill). The same layout the desktop app vendors
  and `deploy/web-static/` serves.
- `SHA256SUMS`.
- `attestation.sigstore.json`: the SLSA provenance attestation of the tarball. The signer is the workflow
  `release.yml` on `main`, for nightlies and releases alike:

  ```sh
  gh attestation verify sidevoice-web-0.2.0.tar.gz \
    --repo sidevoice/sidevoice-web \
    --bundle attestation.sigstore.json \
    --cert-identity 'https://github.com/sidevoice/sidevoice-web/.github/workflows/release.yml@refs/heads/main' \
    --deny-self-hosted-runners
  ```

The container image, `ghcr.io/sidevoice/sidevoice-web`: `deploy/web-static/Dockerfile` built from the same commit,
for `linux/amd64` and `linux/arm64` (one manifest list, so Apple silicon runs it natively), pushed by `release.yml`
once the tests pass. Tags: `:nightly` on every push to `main`; `:vX.Y.Z` and `:latest` on a release. Its provenance
is an attestation stored beside it in the registry, signed by the same workflow as the tarball's:

```sh
gh attestation verify oci://ghcr.io/sidevoice/sidevoice-web:v0.2.1 --repo sidevoice/sidevoice-web \
  --cert-identity 'https://github.com/sidevoice/sidevoice-web/.github/workflows/release.yml@refs/heads/main'
```

The changelog is written from the squashed PR titles. To change it, edit `CHANGELOG.md` in the release PR right
before merging it: any later merge into `main` regenerates the PR. After the release, fix the notes on the
Release itself.

## A patch without what `main` has

When `main` already carries something not ready to be released, a patch is made from the last release:

1. Branch `release/X.Y` from the tag, and a pull request into it with the fix (merged into `main` too) and, by hand,
   what a release pull request changes: the versions and `CHANGELOG.md`. Run `ci` on its branch by hand
   (`gh workflow run ci.yml --ref <branch>`): it starts by itself only for pull requests into `main`.
2. Once merged, tag the merge commit and draft the release: `gh release create vX.Y.Z --draft --verify-tag`, with that
   version's changelog as its notes.
3. `gh workflow run release.yml --ref main -f tag=vX.Y.Z` builds, attests and publishes it as any other release. It
   runs from `main` so that the signer is the same. It becomes the latest release and the `:latest` image, so this is
   only for the newest version.

## The Sidevoice service minor this web works with

`apps/web/public/service.pin.json` (`{ "minor": "0.23" }`) declares the one minor of the Sidevoice service this web speaks
the contract of. It ships in the build (`voice/service.pin.json`); the page judges every machine against it, and the
desktop app reads it from the web it bundles (`web.pin.json`), updating this device's service to the newest patch of that
minor and never to the next one. A service release that is a minor (`feat` in the service) arrives with the web (and so the
desktop app) that bumps this file; a patch (`fix`) needs nothing here. This file is the only place the minor is written. CI (`ci.yml`, job `service-pin`) fails every PR, and so the release PR, while the pin is not the minor of the latest service release: a service minor cannot ship web releases without this file moving. A PR that moves it is a change of the web and is titled `feat(deps): ...` (guideline, section 1).

## Which version comes next

`fix:` → patch, `feat:` → minor. While the version is 0.x a breaking change (`feat!:` or a `BREAKING CHANGE:`
footer) bumps the minor, not the major. `docs:`, `chore:`, `ci:`, `test:`, `refactor:` alone make no release. `@sidevoice/engine` and `@sidevoice/voice` are compiled into the build (exact versions in `apps/web/package.json`): a PR that moves one of them is a change of the web and is titled `fix(deps): ...`, not `chore` (guideline, section 1).

Nothing is tagged by release-please yet: the manifest starts at 0.1.0 (the version the packages carry), and
release-please reads the history from the commit where this repository became the web alone (`bootstrap-sha`).
The first release PR proposes 0.2.0 if there is a `feat`. To publish another version, use `Release-As` (below).

The `v0.4.3`, `v0.5.0` and `v0.6.0` tags in this repository come from the history before the web had a
repository of its own; they are not releases of the web. A web version that reaches one of them would collide with it.

## A release candidate, or any explicit version

Put the footer as the **last line of a PR's description** (the squash commit takes the description as its body):

```
Release-As: 0.3.0-rc.1
```

The release PR then proposes exactly that version. A version with a `-` suffix is published as a **pre-release
and never as latest**. The next candidate is `Release-As: 0.3.0-rc.2`; the final one is `Release-As: 0.3.0`
(say it: after a candidate, do not leave the next version to the computation). With nothing else to merge, a PR
with one empty commit (`git commit --allow-empty`) carries the footer.

## Nightly

Every green `release` run on `main` moves the tag `nightly` to that commit and replaces every asset of the one
`nightly` pre-release: `sidevoice-web-nightly.tar.gz`, `SHA256SUMS` and `attestation.sigstore.json`; the image's
`:nightly` tag moves to the same commit. Its notes
give the commit. It is a snapshot, not a version: it is never
latest, and release-please ignores the tag (it is not `vX.Y.Z`). Pin a `vX.Y.Z` release, never `nightly`.

Build artifacts on Actions runs are kept 7 days, for debugging only. Download from Releases.

## When something fails

- The build of a release fails: the Release stays a draft, its tag in place. Fix forward if needed, then re-run
  the failed jobs of that `release-please` run (Actions). Nothing is published until every job passed.
- A `nightly` run fails: the previous snapshot stays. The next green push replaces it.
- Only the image fails (the `Container image` job): the tarball and the Release are published regardless, and the
  image tags stay where they were. Re-run that job; it pushes the same commit.

## What this needs from the repository settings

- Settings → Actions → General → **Allow GitHub Actions to create and approve pull requests**: without it
  release-please cannot open its PR.
- Squash merging, with the PR title as the commit message.
- The container package `sidevoice-web` public: the first push creates it private, and its visibility can only be
  changed by an owner, once, in the package's settings (Package settings → Danger zone → Change visibility). The
  workflow's `GITHUB_TOKEN` writes it (`packages: write`); the image's source label links it to this repository.
- Required checks **PR title is a conventional commit** and **Build, test and package** (`ci`). release-please's own PR gets it through a dispatched run
  (its pushes start no workflow by themselves).
