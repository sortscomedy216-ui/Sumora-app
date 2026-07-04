const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const sizes = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192
};

async function generateIcons() {
  const sourceImage = 'public/logo.png';
  if (!fs.existsSync(sourceImage)) {
    console.error('Source image not found');
    return;
  }

  for (const [dir, size] of Object.entries(sizes)) {
    const targetDir = path.join('android/app/src/main/res', dir);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    try {
      await sharp(sourceImage)
        .resize(size, size)
        .toFile(path.join(targetDir, 'ic_launcher.png'));
      
      // For round icon, we can make it circular or just copy
      // For simplicity, we just resize since adaptive icons handle rounding in modern android
      await sharp(sourceImage)
        .resize(size, size)
        .toFile(path.join(targetDir, 'ic_launcher_round.png'));

      await sharp(sourceImage)
        .resize(size, size)
        .toFile(path.join(targetDir, 'ic_launcher_foreground.png'));
        
      console.log(`Generated ${size}x${size} for ${dir}`);
    } catch (e) {
      console.error(`Failed for ${dir}:`, e);
    }
  }
}

generateIcons();
