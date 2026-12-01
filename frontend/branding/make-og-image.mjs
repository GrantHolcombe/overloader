// Renders branding/og-image.svg to public/og-image.png (1200 x 630), the link-preview image.
// Run from frontend/:  npm run og-image
import sharp from "sharp";

await sharp("branding/og-image.svg", { density: 144 })
  .resize(1200, 630)
  .png({ compressionLevel: 9 })
  .toFile("public/og-image.png");
console.log("wrote public/og-image.png");
