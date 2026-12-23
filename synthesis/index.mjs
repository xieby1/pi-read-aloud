import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Kokoro } from './kokoro/index.mjs';
import { Doubao } from './doubao.mjs';
import { CachedBackend } from './cache.mjs';

const DOUBAO_KEY_FILE = 'Gist/Vault/AI/volcengine/tts.txt';
const DOUBAO_VOICE = 'multi_female_tuanzi_v3_uranus_bigtts'; // 团子 3.0
const DOUBAO_SPEED = 1.2; // voice_settings.speed, 0.5-2.0

function readKeyFile() {
  try { return readFileSync(join(homedir(), DOUBAO_KEY_FILE), 'utf8').trim(); } catch { return ''; }
}

export function createSpeechBackend({ logPath = join(homedir(), '.pi/agent/read-aloud.log') } = {}) {
  const doubaoKey = process.env.VOLCENGINE_TTS_API_KEY?.trim() || readKeyFile();
  const speed = Number(process.env.VOLCENGINE_TTS_SPEED);
  const backend = doubaoKey
    ? new Doubao({
        apiKey: doubaoKey,
        voice: process.env.VOLCENGINE_TTS_VOICE || DOUBAO_VOICE,
        speed: Number.isFinite(speed) && speed > 0 ? speed : DOUBAO_SPEED,
      })
    : new Kokoro({
        modelDir: process.env.PI_READ_ALOUD_MODEL_DIR || join(homedir(), '.pi/models/tts/kokoro-multi-lang-v1_1'),
        logPath,
      });
  return new CachedBackend(backend);
}
