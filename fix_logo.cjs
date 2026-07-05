const sharp = require('sharp');
const fs = require('fs');

async function convertLogo() {
  const svg = fs.readFileSync('logo.svg');
  await sharp(svg)
    .resize(512, 512)
    .png()
    .toFile('public/logo.png');
    
  console.log("public/logo.png created successfully");
}
convertLogo().catch(console.error);
