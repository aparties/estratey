const fs = require('fs');
const path = require('path');

// 1. Create directory public if it doesn't exist
const publicDir = path.join(__dirname, '../public');
const appDir = path.join(__dirname, '../src/app');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

// 2. Generate Minimalist SVG Icon & Logo
const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="bullGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34d399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="bearGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fb7185"/>
      <stop offset="100%" stop-color="#e11d48"/>
    </linearGradient>
    <linearGradient id="glowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Outer Rounded Square Container -->
  <rect width="64" height="64" rx="16" fill="url(#bgGrad)" stroke="#1e293b" stroke-width="1.5"/>
  <circle cx="32" cy="32" r="24" fill="url(#glowGrad)"/>

  <!-- Geometric Minimalist Dual Chevron (OPEX 8 / Bull & Bear) -->
  <!-- Upper Chevron (Bull / TQQQ Reversal) -->
  <path d="M 18 29 L 32 15 L 46 29 L 40.5 29 L 32 20.5 L 23.5 29 Z" fill="url(#bullGrad)"/>

  <!-- Center Minimalist Nexus Node (Day 8 Pivot) -->
  <circle cx="32" cy="32" r="2.5" fill="#f8fafc" opacity="0.9"/>

  <!-- Lower Chevron (Bear / SQQQ Reversal) -->
  <path d="M 18 35 L 32 49 L 46 35 L 40.5 35 L 32 43.5 L 23.5 35 Z" fill="url(#bearGrad)"/>
</svg>`;

// Write SVG icons
fs.writeFileSync(path.join(appDir, 'icon.svg'), svgIcon);
fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgIcon);
fs.writeFileSync(path.join(publicDir, 'logo.svg'), svgIcon);
console.log('✅ Generated icon.svg in src/app/ and public/');

// 3. Generate Minimalist Full Horizontal Logo (SVG)
const svgLogoFull = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 64" width="280" height="64">
  <defs>
    <linearGradient id="bgLGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="bLGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34d399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="rLGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fb7185"/>
      <stop offset="100%" stop-color="#e11d48"/>
    </linearGradient>
  </defs>

  <!-- Icon Emblem -->
  <g transform="translate(4, 4)">
    <rect width="56" height="56" rx="14" fill="url(#bgLGrad)" stroke="#1e293b" stroke-width="1.5"/>
    <path d="M 16 26 L 28 14 L 40 26 L 35 26 L 28 19 L 21 26 Z" fill="url(#bLGrad)"/>
    <circle cx="28" cy="28" r="2.5" fill="#f8fafc" opacity="0.9"/>
    <path d="M 16 30 L 28 42 L 40 30 L 35 30 L 28 37 L 21 30 Z" fill="url(#rLGrad)"/>
  </g>

  <!-- Typography Brand -->
  <text x="74" y="32" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="900" letter-spacing="1.5">
    OPEX<tspan fill="#10b981">·8</tspan>
  </text>
  <text x="75" y="48" fill="#64748b" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="600" letter-spacing="1">
    QUANT CYCLE · TQQQ &amp; SQQQ
  </text>
</svg>`;

fs.writeFileSync(path.join(publicDir, 'logo-full.svg'), svgLogoFull);
console.log('✅ Generated logo-full.svg in public/');

// 4. Generate a valid standard 32x32 32-bit BMP ICO binary file
function create32x32Ico() {
  const width = 32;
  const height = 32;
  const bpp = 32; // RGBA

  // Color helper (r, g, b, a)
  function setPixel(buf, x, y, r, g, b, a) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    // BMP pixels are stored upside-down: row 0 is the bottom row
    const bmpY = height - 1 - y;
    const offset = (bmpY * width + x) * 4;
    buf[offset] = b;     // Blue
    buf[offset + 1] = g; // Green
    buf[offset + 2] = r; // Red
    buf[offset + 3] = a; // Alpha
  }

  const pixelData = Buffer.alloc(width * height * 4, 0);

  // Draw background: rounded square
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Corner check for radius ~6
      let inside = true;
      const r = 5;
      if (x < r && y < r && (x - r) * (x - r) + (y - r) * (y - r) > r * r) inside = false;
      if (x >= width - r && y < r && (x - (width - r - 1)) * (x - (width - r - 1)) + (y - r) * (y - r) > r * r) inside = false;
      if (x < r && y >= height - r && (x - r) * (x - r) + (y - (height - r - 1)) * (y - (height - r - 1)) > r * r) inside = false;
      if (x >= width - r && y >= height - r && (x - (width - r - 1)) * (x - (width - r - 1)) + (y - (height - r - 1)) * (y - (height - r - 1)) > r * r) inside = false;

      if (inside) {
        // Dark slate-950 background
        setPixel(pixelData, x, y, 11, 17, 32, 255);
      }
    }
  }

  // Draw Top Chevron (Emerald green: 16, 185, 129)
  // Arrow pointing up from y=7 to y=14, centered at x=16
  for (let y = 7; y <= 14; y++) {
    const spread = y - 7;
    for (let dx = -spread; dx <= spread; dx++) {
      const thickness = 2;
      if (Math.abs(dx) >= spread - thickness || y <= 9) {
        setPixel(pixelData, 16 + dx, y, 16, 185, 129, 255);
      }
    }
  }

  // Draw Center Node (White: 255, 255, 255)
  setPixel(pixelData, 15, 15, 255, 255, 255, 255);
  setPixel(pixelData, 16, 15, 255, 255, 255, 255);
  setPixel(pixelData, 15, 16, 255, 255, 255, 255);
  setPixel(pixelData, 16, 16, 255, 255, 255, 255);

  // Draw Bottom Chevron (Rose red: 244, 63, 94)
  // Arrow pointing down from y=17 to y=24, centered at x=16
  for (let y = 17; y <= 24; y++) {
    const spread = 24 - y;
    for (let dx = -spread; dx <= spread; dx++) {
      const thickness = 2;
      if (Math.abs(dx) >= spread - thickness || y >= 22) {
        setPixel(pixelData, 16 + dx, y, 244, 63, 94, 255);
      }
    }
  }

  // AND mask: 1 bit per pixel, padded to 32 bits (4 bytes) per row = 128 bytes
  const andMask = Buffer.alloc(height * 4, 0);

  // BITMAPINFOHEADER (40 bytes)
  const bih = Buffer.alloc(40);
  bih.writeUInt32LE(40, 0);        // biSize
  bih.writeInt32LE(width, 4);       // biWidth
  bih.writeInt32LE(height * 2, 8);  // biHeight (doubled for ICO)
  bih.writeUInt16LE(1, 12);         // biPlanes
  bih.writeUInt16LE(bpp, 14);       // biBitCount
  bih.writeUInt32LE(0, 16);         // biCompression (BI_RGB)
  bih.writeUInt32LE(pixelData.length + andMask.length, 20); // biSizeImage
  bih.writeInt32LE(0, 24);          // biXPelsPerMeter
  bih.writeInt32LE(0, 28);          // biYPelsPerMeter
  bih.writeUInt32LE(0, 32);         // biClrUsed
  bih.writeUInt32LE(0, 36);         // biClrImportant

  const imageBuffer = Buffer.concat([bih, pixelData, andMask]);

  // ICONDIR (6 bytes)
  const iconDir = Buffer.alloc(6);
  iconDir.writeUInt16LE(0, 0); // Reserved
  iconDir.writeUInt16LE(1, 2); // Type 1 = Icon
  iconDir.writeUInt16LE(1, 4); // 1 Image

  // ICONDIRENTRY (16 bytes)
  const entry = Buffer.alloc(16);
  entry.writeUInt8(width, 0);           // bWidth
  entry.writeUInt8(height, 1);          // bHeight
  entry.writeUInt8(0, 2);               // bColorCount (0 if >= 8bpp)
  entry.writeUInt8(0, 3);               // bReserved
  entry.writeUInt16LE(1, 4);            // wPlanes
  entry.writeUInt16LE(bpp, 6);          // wBitCount
  entry.writeUInt32LE(imageBuffer.length, 8); // dwBytesInRes
  entry.writeUInt32LE(22, 12);          // dwImageOffset (6 + 16 = 22)

  return Buffer.concat([iconDir, entry, imageBuffer]);
}

const icoBuffer = create32x32Ico();
fs.writeFileSync(path.join(appDir, 'favicon.ico'), icoBuffer);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
console.log('✅ Generated favicon.ico in src/app/ and public/ (32x32 ICO binary)');
