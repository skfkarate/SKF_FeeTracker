import sharp from 'sharp';
import { mkdir, readFile, stat, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Pass the original SKF Karate profile picture path.');
const original = await readFile(resolve(source));
const metadata = await sharp(original).metadata();
if (!metadata.width || metadata.width !== metadata.height || metadata.width < 512) {
  throw new Error('Use a square original of at least 512px.');
}
await mkdir('public/brand', { recursive: true });
await sharp(original).webp({ quality: 95, alphaQuality: 100, smartSubsample: true, effort: 6 }).toFile('public/brand/skf-karate.webp');
await sharp(original).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile('public/brand/skf-karate-print.png');
for (const size of [180, 192, 512]) {
  await sharp(original).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(`public/brand/team-skf-icon-${size}.png`);
  await sharp(original).resize(size, size).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(`public/feetrack-${size}.png`);
}
await sharp(original).resize(410, 410).extend({ top: 51, bottom: 51, left: 51, right: 51, background: '#f5f4f0' }).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile('public/brand/team-skf-maskable-512.png');
await sharp(original).resize(64, 64).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile('src/app/icon.png');
await sharp(original).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile('public/logo.png');
if ((await stat('public/brand/skf-karate-print.png')).size > original.length) await copyFile(resolve(source), 'public/brand/skf-karate-print.png');
await copyFile('public/brand/skf-karate-print.png', 'public/logo.png');
console.log(JSON.stringify({ sourceSha256: createHash('sha256').update(original).digest('hex'), resolution: `${metadata.width}x${metadata.height}`, webpBytes: (await stat('public/brand/skf-karate.webp')).size }));
