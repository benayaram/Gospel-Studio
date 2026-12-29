import { createCanvas, loadImage } from "@napi-rs/canvas";
import sharp from "sharp";
import yauzl from "yauzl";
import Papa from "papaparse";
import { draw } from "./art.mjs";
import { check, hash, file, valid } from "./store.mjs";
export async function render(u, p) {
  let c = createCanvas(1080, 1080),
    images = {};
  for (let k of ["logo", "speaker"])
    if (p.brand[k]) images[k] = await loadImage(await file(u, p.brand[k]));
  try {
    draw(c, p, p.brand, images);
  } catch (e) {
    check(false, e.message);
  }
  return c.toBuffer("image/png");
}
export async function png(b) {
  try {
    let img = sharp(b, { limitInputPixels: 8000000 });
    check(["png", "jpeg", "webp"].includes((await img.metadata()).format));
    return await img.png().toBuffer();
  } catch {
    check(false, "Invalid or oversized image");
  }
}
export async function archive(buf, max) {
  check(buf.length <= max * 1048576, "ZIP too large");
  let files = new Map(),
    total = 0;
  await new Promise((resolve, reject) =>
    yauzl.fromBuffer(
      buf,
      { lazyEntries: true, strictFileNames: true },
      (err, z) => {
        if (err) return reject(err);
        z.on("error", reject)
          .on("end", resolve)
          .on("entry", (e) => {
            let n = e.fileName;
            if (n.endsWith("/")) return z.readEntry();
            total += e.uncompressedSize;
            if (
              files.size >= 100 ||
              total > max * 4194304 ||
              e.uncompressedSize > 100 * e.compressedSize ||
              n.includes("..") ||
              files.has(n) ||
              ((e.externalFileAttributes >>> 16) & 61440) === 40960 ||
              !(
                /\.(png|jpe?g|webp)$/i.test(n) ||
                ["manifest.json", "metadata.csv"].includes(n)
              )
            )
              return reject(Error("Unsafe entry"));
            z.openReadStream(e, (err, s) => {
              if (err) return reject(err);
              let a = [];
              s.on("error", reject)
                .on("data", (b) => a.push(b))
                .on("end", () => {
                  files.set(n, Buffer.concat(a));
                  z.readEntry();
                });
            });
          });
        z.readEntry();
      },
    ),
  ).catch(() => check(false, "Unsafe or damaged ZIP"));
  let rows = [];
  try {
    if (files.has("manifest.json"))
      rows = JSON.parse(files.get("manifest.json").toString());
    else if (files.has("metadata.csv"))
      rows = Papa.parse(files.get("metadata.csv").toString(), {
        header: true,
        skipEmptyLines: true,
      }).data;
    check(
      Array.isArray(rows) &&
        rows.length <= 100 &&
        rows.every((r) => typeof r?.imagePath === "string"),
    );
  } catch {
    check(false, "Expected manifest array with imagePath");
  }
  let result = [],
    size = 0;
  for (let [path, b] of files) {
    if (["manifest.json", "metadata.csv"].includes(path)) continue;
    let row = rows.find((r) => r.imagePath === path) || {},
      date =
        row.date ||
        path
          .split("/")
          .pop()
          .split(/\.(?:png|jpe?g|webp)$/i)[0];
    let data = await png(b);
    size += data.length;
    check(size <= 60000000, "Expanded images exceed 60 MB");
    result.push({
      path,
      date: valid(date) ? date : "",
      data,
      checksum: hash(data),
      bytes: data.length,
      row,
      thumb: (await sharp(data).resize(90, 90).jpeg().toBuffer()).toString(
        "base64",
      ),
    });
  }
  for (let r of rows)
    if (!files.has(r.imagePath))
      result.push({ path: r.imagePath, missing: true });
  return result;
}
