---
date: 2027-01-01
status: proposed
---

# Process photos in the browser

## Context

A blogger needs to arrange photos and check upload limits before saving.
The limit applies to the complete image, including the frame.

## Decision

Open a local page and use the browser to decode and combine photos.
Measure each encoded file and use the same bytes for the preview and download.
Check the format because [the HTML standard](https://html.spec.whatwg.org/multipage/canvas.html#dom-canvas-toblob-dev) specifies a fallback to Portable Network Graphics (PNG).

## Alternatives

A native program could ship codecs for more camera formats.
It would need a separate installation for each platform.
The existing framing command processes one photo per output.

## Consequences

The page works offline, but format support and compression depend on the browser.
Reconsider native processing if the workflow requires consistent camera format support across browsers.

## Confirmation

Open the page offline and combine portrait and landscape photos.
Decode the download and compare its dimensions and byte count with the selected limits.
