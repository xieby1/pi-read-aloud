#!/usr/bin/env node
// Download and verify the Kokoro v1.1 multilingual model into
// ~/.pi/models/tts/kokoro-multi-lang-v1_1 (or PI_READ_ALOUD_MODEL_DIR / argv[2]).
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const MODEL_ID = 'kokoro-multi-lang-v1_1';
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${MODEL_ID}.tar.bz2`;
const SHA256_HEX = 'b78e1ac42b852e839cceaafbe88f66806bf5860992d1d7b9a3f2ad1198427aed';
const REQUIRED_FILES = [
  'model.onnx', 'voices.bin', 'tokens.txt',
  'lexicon-us-en.txt', 'lexicon-zh.txt',
  'number-zh.fst', 'date-zh.fst', 'phone-zh.fst',
];

const target = process.argv[2]
  || process.env.PI_READ_ALOUD_MODEL_DIR
  || join(homedir(), '.pi/models/tts', MODEL_ID);

if (existsSync(join(target, 'model.onnx')) && existsSync(join(target, 'espeak-ng-data'))) {
  console.log(`Model already present at ${target}`);
  process.exit(0);
}

const work = await mkdtemp(join(tmpdir(), 'pi-read-aloud-model-'));
try {
  const archivePath = join(work, `${MODEL_ID}.tar.bz2`);
  console.log(`Downloading ${URL}...`);
  const response = await fetch(URL);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== SHA256_HEX) throw new Error(`SHA256 mismatch: expected ${SHA256_HEX}, got ${digest}`);
  await writeFile(archivePath, bytes);

  const extracted = join(work, 'extracted');
  await mkdir(extracted, { recursive: true });
  execFileSync('tar', ['-xjf', archivePath, '--strip-components=1', '-C', extracted], { stdio: 'inherit' });
  for (const name of REQUIRED_FILES) {
    if (!(await stat(join(extracted, name))).size) throw new Error(`Missing model file: ${name}`);
  }
  if (!(await stat(join(extracted, 'espeak-ng-data'))).isDirectory()) {
    throw new Error('Missing espeak-ng-data directory');
  }
  await mkdir(target, { recursive: true });
  await cp(extracted, target, { recursive: true });
  console.log(`Installed Kokoro model to ${target}`);
} finally {
  await rm(work, { recursive: true, force: true });
}
