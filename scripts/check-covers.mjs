// The site can build from cached images. Probe the actual sources separately
// so a temporary outage does not block unrelated deployments.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import sharp from 'sharp';

const { baseURL } = parse(readFileSync('hugo.yaml', 'utf8'));
const games = Object.entries(parse(readFileSync('data/games.yaml', 'utf8')));
const CONCURRENCY = 5;

async function probe([slug, { image }]) {
  const response = await fetch(image, {
    headers: { 'User-Agent': `Mozilla/5.0 (compatible; Hugo; +${baseURL})` },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  await sharp(await response.arrayBuffer()).resize(460, 215).webp().toBuffer();
  console.log(`${slug} OK`);
}

for (let i = 0; i < games.length; i += CONCURRENCY) {
  const batch = games.slice(i, i + CONCURRENCY);
  const results = await Promise.allSettled(batch.map(probe));
  results.forEach((result, idx) => {
    if (result.status === 'rejected') {
      const [slug, { image }] = batch[idx];
      console.error(`${slug} (${image}) ${result.reason?.message ?? result.reason}`);
      process.exitCode = 1;
    }
  });
}
