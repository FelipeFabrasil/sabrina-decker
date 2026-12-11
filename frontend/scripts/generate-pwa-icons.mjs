/**
 * Generates PWA PNG icons from a simple monogram SVG (blush rose palette).
 * Requires sharp (not a project dep): npm i --no-save sharp && npm run icons:generate
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = join(__dirname, '../public/icons')
mkdirSync(outDir, { recursive: true })

const accent = '#be4a6e'
const blush = '#f0b8cb'
const panel = '#fff8fb'

function iconSvg(size, { maskable = false } = {}) {
  // Maskable: keep content in ~80% safe zone with soft blush padding
  const pad = maskable ? size * 0.1 : 0
  const inner = size - pad * 2
  const cx = size / 2
  const cy = size / 2
  const r = maskable ? inner / 2 : size / 2
  const fontSize = Math.round(inner * 0.52)
  const strokeW = Math.max(2, Math.round(size * 0.012))

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${panel}"/>
      <stop offset="55%" stop-color="#fdf2f7"/>
      <stop offset="100%" stop-color="${blush}"/>
    </linearGradient>
    <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="#a63d5c"/>
    </linearGradient>
  </defs>
  ${maskable ? `<rect width="${size}" height="${size}" fill="${blush}"/>` : ''}
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#bg)"/>
  <circle cx="${cx}" cy="${cy}" r="${r - strokeW * 2.5}" fill="none" stroke="url(#ring)" stroke-width="${strokeW * 1.8}" opacity="0.85"/>
  <text x="${cx}" y="${cy + fontSize * 0.36}" text-anchor="middle"
    font-family="Georgia, 'Times New Roman', serif" font-size="${fontSize}"
    font-weight="600" fill="${accent}">S</text>
  <circle cx="${cx + inner * 0.22}" cy="${cy - inner * 0.28}" r="${Math.max(3, size * 0.035)}" fill="${accent}" opacity="0.35"/>
</svg>`
}

const targets = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'icon-512-maskable.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180 },
]

for (const t of targets) {
  const svg = Buffer.from(iconSvg(t.size, { maskable: t.maskable }))
  const png = await sharp(svg).png().toBuffer()
  const path = join(outDir, t.name)
  writeFileSync(path, png)
  console.log('wrote', path, `(${png.length} bytes)`)
}

// Also refresh favicon as matching SVG
const fav = iconSvg(64)
writeFileSync(join(__dirname, '../public/favicon.svg'), fav)
console.log('updated favicon.svg')
