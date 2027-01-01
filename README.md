# Photo-tools

Arrange, frame, and resize local photos for blog posts with pixel and file size limits.

## Installation

```sh
brew install mise imagemagick
mise trust
mise install node
```

## Usage

```nu
mise x -- ./photo-tools portrait.jpg landscape.jpg -o post.webp --max-bytes 500KB
```

## Documentation

[Read the documentation](docs/README.md).

## License

Licensed under the [Apache License, Version 2.0](LICENSE-APACHE) or the [Massachusetts Institute of Technology (MIT) license](LICENSE-MIT), at your option.

Contributions use both licenses unless you state other terms.
