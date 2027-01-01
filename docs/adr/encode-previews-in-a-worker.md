---
date: 2027-01-01
status: proposed
---

# Encode previews in a worker

## Context

After a layout change, Chromium sometimes held a canvas export for over six seconds on Linux.
[Chromium schedules some encoders during idle time](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/html/canvas/canvas_async_blob_creator.cc).
The editor must open from disk and keep photos local.

## Decision

Transfer a bitmap to a local worker for [encoding with OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas/convertToBlob).
Build the worker from bundled code so the editor needs no server.
Keep the existing encoder for browsers that can't start the worker.

## Alternatives

Waiting longer in tests leaves the delay in the editor.
Synchronous encoding would block editing while the browser processes large photos.

## Consequences

Each encoding attempt needs a worker and a bitmap.
Revisit worker reuse if startup costs dominate repeated compression attempts.

## Confirmation

Hold the main thread encoder and change layouts.
Check that the preview matches the selected layout and download.
Verify the fallback with workers unavailable.
