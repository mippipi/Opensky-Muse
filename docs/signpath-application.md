# SignPath Foundation application draft (not yet submitted)

Prepared 2026-12-18. Submission requires the project owner's final review
and a SignPath account with MFA; do not submit automatically.

- Project name: Opensky Muse fork
- Repository: https://github.com/mippipi/Opensky-Muse (public, MIT)
- Upstream: https://github.com/saadkamal/opensky (MIT, publishes signed
  Windows builds; this fork is based on upstream 0.9.2)
- Description: Fork of the open-source Opensky desktop agent adding a
  Phase 1 read-only MCP bridge for Muse (status / observe / point / stop;
  no clicking). Fork versions are 1.0.x, displayed as
  "1.0.3 (based on Opensky 0.9.2)".
- Artifact to sign: Opensky-<version>-win-x64-Setup.exe, built only by
  GitHub Actions (.github/workflows/release-windows.yml) from version tags,
  published as GitHub Releases with latest.yml and SHA256SUMS.txt.
- Roles: Authors / Reviewers / Approvers: @mippipi (repository owner,
  GitHub MFA enabled). Each release signing request is manually approved.
- Code signing policy: README.md, "Code signing policy" section.
- Bundled components and licenses (all OSI-approved, no proprietary code):
  Electron (MIT), whisper.cpp (MIT), llama.cpp (MIT), koffi (MIT),
  tesseract-wasm (BSD-2-Clause), Whisper ggml-small model (MIT).
  Upstream binaries are included unsigned inside the signed installer.
- Privacy: no data is transferred unless the user configures an AI
  provider; the MCP bridge listens on loopback only and requires a
  bearer key.

## Known eligibility risks to confirm before applying

1. SignPath conditions for modified upstream software ask that the project
   "visibly uses a fork of the upstream project, e.g. using GitHub's fork
   feature". This repository was created empty, not via GitHub's fork
   feature, so it does not show a fork relationship. Recreating it as a
   GitHub fork of saadkamal/opensky (renamed to Opensky-Muse) would match
   the condition literally.
2. "Released" and reputation: the fork must already be released in the
   form to be signed; publish at least the first installer release first.
3. Desktop-control software may draw extra scrutiny under the privacy /
   no-hacking-tools conditions; the read-only bridge scope and approval
   model should be explained in the application.

## After approval

Enable the disabled SignPath step in
.github/workflows/release-windows.yml (set the SIGNPATH_* variables and
secrets from the SignPath project), sign the installer before computing
SHA256SUMS, and update the README status line.
