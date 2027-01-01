---
date: 2027-01-01
status: proposed
---

# Share layouts with the command line

## Context

Bloggers also need to prepare photos directly from a shell.
The [browser editor](process-photos-in-the-browser.md) needs a file picker and depends on browser codecs.

## Decision

Run the same TypeScript layout and size checks under Node.js.
Use [ImageMagick](https://imagemagick.org/command-line-processing/) to orient, resize, and composite local images.
Pass arguments directly and measure the encoded output before creating a file.

## Alternatives

Running a browser in the background would reuse the renderer but require a browser installation.
ImageMagick supports more camera formats on machines with the corresponding codecs.

## Consequences

The command needs ImageMagick and Node.js.
The encoders can choose different quality levels under the same byte limit.
Revisit the choice if the two interfaces need identical bytes.

## Confirmation

Run the command with portrait and landscape inputs.
Check dimensions and file size independently and verify that existing files survive a name collision.
