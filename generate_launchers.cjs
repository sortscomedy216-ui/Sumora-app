const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const resDir = path.join(__dirname, 'android/app/src/main/res');
const foregroundSrc = 'public/logo.png'; // Now it is a valid PNG!

// adaptive icon foreground sizes (108dp * density)
// mdpi: 108px, hdpi: 162px, xhdpi: 216px, xxhdpi: 324px, xxxhdpi: 432px
const adaptiveSizes = {
  'mipmap-mdpi': 108,
  'mipmap-hdpi': 162,
  'mipmap-xhdpi': 216,
  'mipmap-xxhdpi': 324,
  'mipmap-xxxhdpi': 432
};

// legacy icon sizes (48dp * density)
// mdpi: 48px, hdpi: 72px, xhdpi: 96px, xxhdpi: 144px, xxxhdpi: 192px
const legacySizes = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192
};

async function generate() {
  for (const [dir, size] of Object.entries(adaptiveSizes)) {
    const outPath = path.join(resDir, dir, 'ic_launcher_foreground.png');
    if (!fs.existsSync(path.dirname(outPath))) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
    }
    await sharp(foregroundSrc).resize(size, size).toFile(outPath);
    console.log(`Generated ${outPath}`);
  }

  for (const [dir, size] of Object.entries(legacySizes)) {
    const outPath = path.join(resDir, dir, 'ic_launcher.png');
    const roundOutPath = path.join(resDir, dir, 'ic_launcher_round.png');
    
    if (!fs.existsSync(path.dirname(outPath))) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
    }
    
    // For legacy, composite foreground over white background
    const bg = sharp({
      create: { width: size, height: size, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
    });
    
    // Calculate foreground size for legacy (usually takes up 75-80% of space)
    const fgSize = Math.round(size * 0.7);
    const fgBuffer = await sharp(foregroundSrc).resize(fgSize, fgSize).toBuffer();
    
    await bg.composite([{ input: fgBuffer, gravity: 'center' }]).png().toFile(outPath);
    console.log(`Generated ${outPath}`);
    
    // For round icon, create a circular mask
    const circleSvg = `<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2}" /></svg>`;
    const roundBg = sharp({
      create: { width: size, height: size, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } }
    }).composite([{ input: fgBuffer, gravity: 'center' }]);
    
    const roundBuffer = await roundBg.png().toBuffer();
    await sharp(roundBuffer).composite([{ input: Buffer.from(circleSvg), blend: 'dest-in' }]).png().toFile(roundOutPath);
    console.log(`Generated ${roundOutPath}`);
  }
}

generate().catch(console.error);
