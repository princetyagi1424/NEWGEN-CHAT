#!/usr/bin/env node
/** Generate CYPHER PWA icons at build time (no external deps). */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
mkdirSync(join(root, 'public', 'icons'), { recursive: true })

function crcTable() {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
}
const CRC = crcTable()
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function u32(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n >>> 0)
  return b
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii')
  const len = u32(data.length)
  const crc = u32(crc32(Buffer.concat([t, data])))
  return Buffer.concat([len, t, data, crc])
}

function pixel(x, y, size) {
  const cx = size / 2
  const cy = size / 2
  const d = Math.hypot(x - cx, y - cy)
  if (d > size * 0.48) return [0, 0, 0, 0]
  const t = (x + y) / (2 * size)
  const r = Math.round(109 + (217 - 109) * (1 - Math.abs(t - 0.5)))
  const g = Math.round(40 + (182 - 40) * t)
  const b = Math.round(217 + (212 - 217) * t)
  const ringOuter = size * 0.28
  const ringInner = size * 0.175
  const gap = x > cx && Math.abs(y - cy) < size * 0.09
  if (d > ringInner && d < ringOuter && !gap) return [255, 255, 255, 245]
  if (d < ringInner) return [255, 255, 255, 28]
  return [Math.min(255, r), Math.min(255, g), Math.min(255, b), 255]
}

function writePng(size, outPath) {
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    row[0] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y, size)
      const i = 1 + x * 4
      row[i] = r; row[i + 1] = g; row[i + 2] = b; row[i + 3] = a
    }
    rows.push(row)
  }
  const raw = Buffer.concat(rows)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  writeFileSync(outPath, png)
}

const iconsDir = join(root, 'public', 'icons')
writePng(192, join(iconsDir, 'icon-192.png'))
writePng(512, join(iconsDir, 'icon-512.png'))
writePng(180, join(root, 'public', 'apple-touch-icon.png'))
console.log('CYPHER icons written')
