# Photo editing guide

## Prepare a post

Follow the [command line guide](usage.md) to combine photos in order or compare layouts in the terminal.
Use the [browser editor](usage.md#preview-in-a-browser) to adjust a collage before saving.

[Choose a layout](usage.md#choose-a-layout) for a mix of portrait and landscape photos.
[Style the frame](usage.md#style-the-frame) to control margins, gaps, and rounded corners.
[Set upload limits](usage.md#set-upload-limits) to fit a blog’s size restrictions or [export individual photos](usage.md#process-individual-photos) for a gallery.

## Set up the command line

On macOS, follow the [installation instructions](../README.md#installation) in a local checkout.
Linux users need [mise](https://mise.jdx.dev/getting-started.html) and [ImageMagick 7](https://imagemagick.org/script/download.php).
Run the following commands in the project directory after reviewing [mise.toml](../mise.toml).

```nu
mise trust
mise install node
mise x -- magick -version
mise x -- ./photo-tools --help
```

The command line needs the `magick` executable on your path.
Run `magick identify -list format` to check which formats your installation supports.

## Development

[Check changes](usage.md#check-changes) with the browser, command line, and mutation tests.
Read the proposals for [local browser processing](adr/process-photos-in-the-browser.md), [shared layouts](adr/share-layouts-with-the-command-line.md), and [background encoding](adr/encode-previews-in-a-worker.md).
