# Contribute to photo-tools

## Reproduce a change

Follow the [setup guide](docs/README.md#set-up-the-command-line) and check that ImageMagick 7 can read and write `.jpg`, `.png`, `.tiff`, and `.webp` files.
Install the project tools and the browser engines from the project directory.

```nu
mise install
mise x -- npm ci --ignore-scripts
mise x -- npx playwright install chromium firefox webkit
mise x -- npm run check
```

On Linux, use `mise x -- npx playwright install --with-deps chromium firefox webkit` to install browser libraries.
Run `mise x -- npm run build` after editing the browser code and open `index.html` locally to inspect the result.

## Test a change

Start with a named test that reproduces the problem.
Use synthetic images so the tests can run without personal photos.
Compare the preview with the saved pixels after a layout change.
For upload limits, check the dimensions and byte count of the saved file.

Run `mise x -- npm test` to rebuild the editor and run the test suite.
Run `mise x -- npm run check` before submitting a pull request.
The check includes linting, type checks, tests, a dependency audit, and a scan for secrets.
Run `mise x -- npm run check:quality` to include the [mutation tests](docs/usage.md#check-changes).

## Check workflow changes

Run `actionlint` and `zizmor --offline .github/workflows/ci.yml` after editing the workflow.
The jobs use the [GitHub runner image for Ubuntu 26.04](https://github.com/actions/runner-images) with ImageMagick 7.
The [actionlint configuration](.github/actionlint.yaml) registers the label for versions that predate the image.

## Submit a pull request

Link the issue and explain the user-visible change.
Include the command you ran and its result.
Use a [Conventional Commits](https://www.conventionalcommits.org/) title.

The project generates the README and license files from [repository.toml](repository.toml).
Propose edits to the source file so a maintainer can regenerate the documents.
