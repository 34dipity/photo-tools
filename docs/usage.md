# Prepare photos for a blog post

Run the commands from the project directory.
The command line uses Node.js and ImageMagick 7.
It runs directly from the checkout without a browser or a package install.
Use absolute paths to photos in other directories.

```sh
mise x -- ./photo-tools --help
mise x -- ./photo-tools portrait.heic wide.jpg slope.png -o post.webp --max-width 1280 --max-bytes 500KB
```

Automatic layout compares rows and columns while keeping the photos in input order.
It favors large photos of similar area and keeps the full image visible.
To compare layouts in the terminal, use the interactive mode.

```sh
mise x -- ./photo-tools -i portrait.heic wide.jpg slope.png -o cover.jpg --aspect 16:9
```

The numbered sketch shows placement before compression.
Enter `left` to feature the first photo on the left or `top` to give it the first row.
Try `swap 1 2`, `edge 1280`, `size 500KB`, `border 24`, or `gap 8`.
Enter `s` to save or `q` to leave without writing a file.

## Choose a layout

Use `row` for a horizontal strip, `column` for a vertical strip, or `rows` for a fixed number of photos per row.
A grid uses equal tiles.
By default it fits the full photo inside each tile.
Add `--crop` to fill each tile from the center.
The canvas ratio controls the whole frame, while the tile ratio applies to individual photos.

```sh
mise x -- ./photo-tools --layout grid --columns 2 --tile 4:5 --crop --background black --gap 8 --border 16 *.jpg -o grid.webp
```

## Set upload limits

The default blog preset limits both dimensions to 1600 pixels and each file to 1,000,000 bytes.
Use `--max-edge` to limit both dimensions or `--max-width` and `--max-height` to set different limits.
Each axis supports up to 8192 pixels.
The whole canvas can contain up to 32,000,000 pixels.

A bare byte limit counts bytes.
Use `500KB` for 500,000 bytes or `500KiB` for 512,000 bytes.
The encoder checks the actual file size.
It can reduce lossy quality and then shrink the whole image.
The border and gaps shrink with the photos.
Lossless compression uses the same size check and skips the quality search.
An impossible budget stops the export.

## Process individual photos

```sh
mise x -- ./photo-tools --batch --preset compact --format jpg -o posts *.heic
```

Batch mode uses each input name with the chosen extension.
Existing files and duplicate output names stop the batch before writing.
If a later photo fails to decode or fit the limit, earlier exports remain in place.
Use a fresh destination for another run.

The command reads the first frame and applies orientation before resizing.
It omits camera metadata from the output.
Input support depends on the installed ImageMagick codecs.

## Preview in a browser

Run the build once and open [the local editor](../index.html).
Select photos or drop them onto the page.
The browser uses its own image codecs and shows the encoded result.
Batch mode previews the first photo and packages the individual files in a ZIP archive.
The size limit applies to each photo.

```sh
mise x -- npm ci
mise x -- npm run build
```

## Check changes

```sh
mise x -- npx playwright install chromium
mise x -- npm run check
```

The command follows the [Command Line Interface Guidelines for help](https://clig.dev/#help).
It prints examples with `--help` and reserves prompts for [interactive terminals](https://clig.dev/#interactivity).

The editor follows the [single-column layout guidance](https://design-system.service.gov.uk/styles/layout/) on small screens.
It uses [headings](https://www.w3.org/WAI/tutorials/page-structure/headings/) for tasks and [fieldsets](https://www.w3.org/WAI/tutorials/forms/grouping/) for layout and export options.
Each setting has a [visible label](https://www.w3.org/WAI/tutorials/forms/labels/).
The [file picker](https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)) and [keyboard controls](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) let people work without dragging.
The preview [names the photos](https://www.w3.org/WAI/tutorials/images/informative/) and reports [status changes](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) without moving focus.
The [error messages](https://www.w3.org/WAI/tutorials/forms/notifications/) suggest how to correct the input.
