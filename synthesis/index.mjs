import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Doubao } from './doubao.mjs';
import { CachedBackend } from './cache.mjs';

const DOUBAO_KEY_FILE = 'Gist/Vault/AI/volcengine/tts.txt';
const DOUBAO_VOICE = 'multi_female_tuanzi_v3_uranus_bigtts'; // 团子 3.0
const DOUBAO_SPEED = 1.2; // voice_settings.speed, 0.5-2.0

function readKeyFile() {
  try { return readFileSync(join(homedir(), DOUBAO_KEY_FILE), 'utf8').trim(); } catch { return ''; }
}

export function createSpeechBackend({ env = process.env } = {}) {
  const doubaoKey = env.VOLCENGINE_TTS_API_KEY?.trim() || readKeyFile();
  const speed = Number(env.VOLCENGINE_TTS_SPEED);
  return new CachedBackend(new Doubao({
    apiKey: doubaoKey,
    voice: env.VOLCENGINE_TTS_VOICE || DOUBAO_VOICE,
    speed: Number.isFinite(speed) && speed > 0 ? speed : DOUBAO_SPEED,
    endpoint: env.VOLCENGINE_TTS_ENDPOINT || undefined,
  }));
}
