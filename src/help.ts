export const help = `photo-tools [options] PHOTO...

Combine photos in argument order.
Save one collage or a separate file for each input with --batch.
Existing files stay intact.

  photo-tools *.jpg -o post.webp --max-width 1280 --max-bytes 500KB
  photo-tools a.jpg b.jpg c.jpg -l left --border 24 --gap 12
  photo-tools --batch *.HEIC -o posts --format jpg --preset compact

Layout
  -i, --interactive    Preview layouts in the terminal before saving
  -l, --layout MODE    auto, row, column, rows, grid, left, top
      --columns N      Grid columns (automatic) or photos per row (2)
      --aspect W:H     Pad the canvas to a ratio such as 16:9 or 1:1
      --tile W:H       Grid tile ratio (default based on photos)
      --crop           Center crop to fill grid tiles
      --spacing MODE   auto, tight, gallery, flush, custom
      --gap PX         Custom gap between photos (default 12)
      --border PX      Custom outer margin (default 0)
      --radius PX      Round each photo corner (0 to 512)
      --keyline PX     Draw a contrasting line inside each photo (0 to 32)
      --background C   white or black
      --rotate DEG     Clockwise rotation after orientation (0, 90, 180, 270)

Export
  -o, --output PATH    File (default collage.jpg) or batch directory
  -b, --batch          Write each photo separately (default directory exports)
      --format TYPE    jpg, png, webp (defaults to the output extension)
      --preset NAME    blog, compact, wide, social
      --max-edge PX    Limit both dimensions (default 1600)
      --max-width PX   Width limit including the frame
      --max-height PX  Height limit including the frame
      --max-bytes N    Per file, in bytes, KB, MB, KiB, or MiB (default 1MB)
      --quality N      Maximum lossy quality from 1 to 100 (default 90)
  -h, --help           Show command help

To meet a byte limit, the encoder can reduce quality and then shrink the whole frame, including borders and gaps.`;
