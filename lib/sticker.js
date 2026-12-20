const crypto = require("crypto");
const sharp = require("sharp");
const webp = require("node-webpmux");

async function imageToWebp(buffer) {
  return sharp(buffer)
    .rotate()
    .resize(512, 512, {
      fit: "contain",
      background: {
        r: 0,
        g: 0,
        b: 0,
        alpha: 0
      }
    })
    .webp({ quality: 82 })
    .toBuffer();
}

async function addExif(buffer, packname, author) {
  const img = new webp.Image();

  await img.load(buffer);

  const json = {
    "sticker-pack-id": crypto.randomUUID(),
    "sticker-pack-name": packname,
    "sticker-pack-publisher": author,
    emojis: ["🤖"]
  };

  const exif = Buffer.from(JSON.stringify({
    "sticker-pack-id": json["sticker-pack-id"],
    "sticker-pack-name": packname,
    "sticker-pack-publisher": author,
    emojis: ["🤖"]
  }));

  img.exif = exif;

  return img.save(null);
}

module.exports = {
  imageToWebp,
  addExif
};
