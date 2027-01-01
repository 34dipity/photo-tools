# Prepare photos for a blog post

Run the commands from the project directory.
The command line uses Node.js and ImageMagick 7.
It runs directly from the checkout without a browser or a package install.
Use absolute paths to photos in other directories.

```nu
mise x -- ./photo-tools --help
mise x -- ./photo-tools portrait.heic wide.jpg slope.png -o post.webp --max-width 1280 --max-bytes 500KB
```

Automatic layout compares rows and columns while keeping the photos in input order.
It favors large photos of similar area and keeps the full image visible.
To compare layouts in the terminal, use the interactive mode.

```nu
mise x -- ./photo-tools -i portrait.heic wide.jpg slope.png -o cover.jpg --aspect 16:9
```

The numbered sketch shows placement and spacing before compression.
Enter `left` to feature the first photo on the left or `top` to give it the first row.
Try `swap 1 2`, `edge 1280`, or `size 500KB`.
Enter `spacing gallery` to frame the composition or `background black` to switch the paper color.
Use `columns 3` to fix the grid width in tiles or `columns auto` to let the grid adapt.
Try `radius 16` and `keyline 1` to change the photo edges.
Enter `s` to save or `q` to leave without writing a file.

## Choose a layout

Use `row` for a horizontal strip, `column` for a vertical strip, or `rows` for a fixed number of photos per row.
The lead layouts put the first photo at the top or on the left.
They compare arrangements for the remaining photos so a large set can occupy more than one row or column.

A grid uses equal tiles.
It chooses the column count to fit the available width and height.
Use `--columns 3` for three columns.
The last row stays centered.
The grid sorts the aspect ratios to find the middle value for the default tile shape.
For an even count, it takes the geometric mean of the two middle values.
A mix of portrait and landscape photos uses square tiles.
Use `--tile 4:5` for portrait tiles.
The grid normally fits the full photo inside each tile.
Add `--crop` to fill each tile from the center.
The canvas ratio controls the whole frame, while the tile ratio applies to individual photos.

```nu
mise x -- ./photo-tools --layout grid --columns 2 --tile 4:5 --crop --background black --gap 8 --border 16 *.jpg -o grid.webp
```

## Style the frame

```nu
mise x -- ./photo-tools --spacing gallery --radius 12 --keyline 1 portrait.jpg landscape.jpg detail.jpg -o story.webp
mise x -- ./photo-tools -i --layout left --background black --spacing tight *.jpg -o feature.jpg
```

The default `--spacing auto` scales the margins and gaps with the composition.
It keeps a single photo unframed, including each file in a batch.
A grid of four square photos at 1600 × 1600 pixels has 12 pixels between tiles and a 16-pixel border.

Use `tight` for narrow gaps or `gallery` for a wider mat around a collage or a single photo.
Use `flush` to remove both gaps and borders.
A fixed canvas shape or a tile that contains the full photo can still leave space around the image.
The automatic styles reduce spacing for small tiles.

Set `--gap` or `--border` to switch to custom spacing.
Custom spacing starts with a 12-pixel gap and no border.
Use only pixel values when setting custom spacing.

The corner radius and keyline start at zero.
The keyline runs inside each visible photo and contrasts with the background.
Small photos limit the radius to half the shorter edge and the line to a quarter of that edge.

## Set upload limits

The default blog preset limits both dimensions to 1600 pixels and each file to 1,000,000 bytes.
Use `--max-edge` to limit both dimensions or `--max-width` and `--max-height` to set different limits.
Enter pixel dimensions, spacing, and quality as decimal integers.
Each axis supports up to 8192 pixels.
The whole canvas can contain up to 32,000,000 pixels.

A bare byte limit counts bytes.
Use `500KB` for 500,000 bytes or `500KiB` for 512,000 bytes.
The limit rounds down to whole bytes after conversion.
For example, `1.001KB` sets a limit of 1,001 bytes.
The encoder checks the actual file size.
It can reduce lossy quality and then shrink the whole image.
The border and gaps shrink with the photos.
Lossless compression uses the same size check and skips the quality search.
Small files can grow even at lower quality settings.
The encoder retries intermediate settings near a small file limit.
It can miss a higher quality setting when the file size changes unpredictably.
If no attempt fits, the export stops.

## Process individual photos

```nu
mise x -- ./photo-tools --batch --preset compact --format jpg -o posts *.heic
```

Batch mode uses each input name with the chosen extension.
Existing files and duplicate output names stop the batch before writing.
The command writes each image to a temporary directory beside the destination.
It creates a hard link to the completed image when the file system supports hard links.
Otherwise, it copies the image without replacing an existing file.
An interruption during the copy can leave a partial file.
If a later photo fails to decode or fit the limit, earlier exports remain in place.
Use a fresh destination for another run.

The command reads the first frame and applies orientation before resizing.
It omits camera metadata from the output.
Input support depends on the installed ImageMagick codecs.

## Preview in a browser

Run the build once and open [the local editor](../index.html).
Select photos or drop them onto the page.
The browser uses its own image codecs and shows the encoded result.
Choose Flush, Tight, Balanced, or Gallery to compare spacing.
Balanced matches `--spacing auto`.
Editing Gap or Border switches to custom spacing.
Use Order to move, rotate, or remove photos.
Select Back to preview to return to the result.
Batch mode previews the first photo and packages the individual files in a ZIP archive.
The size limit applies to each photo.

```nu
mise x -- npm ci
mise x -- npm run build
```

## Check changes

Install the three browser engines after installing the project dependencies.
Run the full check from the project directory.

```nu
mise x -- npx playwright install chromium firefox webkit
mise x -- npm run check:quality
```

The standard check, `npm run check`, includes offline exports with Chromium, Firefox, and WebKit.
It also checks the command line, terminal interaction, and saved pixels.

The [bounded tests](../tests/contracts.test.ts) compare 9,000 small square grids with a search over integer tile sizes.
They check every quality and byte limit from 1 to 100 with a simulated encoder that returns one byte per quality point.
They also test both orientations of a one-pixel strip for every length through 8192 pixels.
The results cover the stated inputs and encoder behavior.

The full check adds `npm run mutate`.
Use `npm run mutate -- --list` to inspect the [selected faults](../tests/faults.ts).
The runner copies the sources into a temporary directory, checks the unmodified tests, and applies one change at a time.
Each change must pass type checking and cause the selected assertion to fail.
A passing test, timeout, build error, or missing test fails the run.

## Design references

The command follows the [Command Line Interface Guidelines for help](https://clig.dev/#help).
It prints examples with `--help` and reserves prompts for [interactive terminals](https://clig.dev/#interactivity).

The editor keeps the preview area stable when the layout changes.
The [spacing buttons](https://www.w3.org/WAI/ARIA/apg/patterns/button/) keep their labels and expose the active choice through `aria-pressed`.
The project uses 48-pixel controls to exceed the [24-pixel baseline](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

The editor follows the [single-column layout guidance](https://design-system.service.gov.uk/styles/layout/) on small screens.
It uses [headings](https://www.w3.org/WAI/tutorials/page-structure/headings/) for tasks and [fieldsets](https://www.w3.org/WAI/tutorials/forms/grouping/) for layout and export options.
Each setting has a [visible label](https://www.w3.org/WAI/tutorials/forms/labels/).
The [file picker](https://html.spec.whatwg.org/multipage/input.html#file-upload-state-(type=file)) and [keyboard controls](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) let people work without dragging.
The preview [names the photos](https://www.w3.org/WAI/tutorials/images/informative/) and reports [status changes](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) without moving focus.
The [error messages](https://www.w3.org/WAI/tutorials/forms/notifications/) suggest how to correct the input.
