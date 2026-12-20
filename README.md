# Crop Chorus

**Crop one image to multiple aspect ratios without losing your subject.** Crop Chorus is an offline focal-point crop tool for creators, editors, and small teams preparing the same image for a feed, a full-height story, and a wide cover.

![Actual Crop Chorus screenshot: a mountain biking illustration in the source, four live crop proofs, and the shared crop area highlighted](docs/demo.svg)

In the included **Last Light Trail** demo, four formats share only **32% of the source**. Drag the marker onto the rider and watch the narrow 9:16 frame follow without changing the image. Download a ZIP with four exact-ratio JPEGs. The wide crop is 1,600 × 900; the narrow crop is 837 × 1,488 because it cannot be made larger at that exact ratio without upscaling.

## Quick start

1. Open [CropChorus.html](dist/CropChorus.html) on GitHub and choose **Download raw file**. Open the downloaded HTML in a browser. There is no installation or server.
2. Try the demo or use **Open image**. Click or drag on the source to set the focal point. With a keyboard, use the horizontal and vertical sliders.
3. Choose the formats. The dashed boundary marks the source area shared by every selected crop. Save one proof or download the full set as a ZIP.

Compare 1:1, 4:5, 9:16, 16:9, 4:3, or 3:2. The focus is a point, not subject detection: the crop stays inside the source, so the point cannot always sit at its center. Crop Chorus does not pad the frame, invent pixels, tune crops separately, or apply platform-specific safe zones. The longest-edge setting is a limit, not an exact dimension; output sizes are whole multiples of each aspect ratio. A ratio that cannot fit at least one such multiple is skipped.

JPEG exports use 92% encoder quality on white; select PNG to keep transparency. Metadata is not intentionally carried into exports. JPEG, PNG, WebP, AVIF, GIF, and BMP imports depend on browser decoding; animation is not exported. The input limit is 36 MiB and 48 megapixels. The tab does not automatically save projects across reloads. Files stay in the browser: no analytics, uploads, CDN, or runtime dependencies.

## Reuse an export setup

For recurring exports, choose your ratios, longest-edge cap and file format once, then use **Save preset** in **Export the set**. Keep the small JSON file wherever you keep project settings. In another tab or with another image, select **Open preset** to apply the same settings.

For example, save a **9:16 + 16:9 / 720 px / PNG** preset for weekly artwork. Reopening it restores the two proof cards and those output settings, but leaves the current photo and focal point alone. The preset stores no image, file name, or focal point. A full image project is never saved.

## Rebuild and test

The included HTML is the actual app. The source is split for review; build and core tests need only modern Node.js:

```sh
npm run build
npm test
```

For the optional offline browser suite:

```sh
npm install
npx playwright install chromium
npm run test:browser
```

The tests cover edge clamping, exact ratios, keyboard and pointer focus, malformed imports, source-size limits, valid and invalid preset imports, actual image and ZIP downloads, 20 responsive widths, and six axe scans. Chromium was tested from a local file with offline mode enabled; Safari, Firefox, physical phones, and very large camera originals were not tested.

**Share:** Crop Chorus turns one photo into a matched set of feed, story, and wide crops. Place one focus point, see what survives all the frames, and download the set. No uploads.
