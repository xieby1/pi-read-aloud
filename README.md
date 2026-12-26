# Pi read aloud

Pi extension and [PI WEB](https://github.com/jmfederico/pi-web) plugin that read assistant replies aloud, with either:

- **Local Kokoro v1.1 (default, offline, CPU-only):** FP32 model, `af_maple` (speaker 0), speed 1, four CPU threads, English/Chinese lexicons and Chinese normalization FSTs. Requires `mpv` for CLI playback.
- **Doubao Seed TTS 3.0 (cloud):** used when a Volcengine API key is configured. Streams over JSONL HTTP `POST https://voice.cn-beijing.volces.com/api/v3/text-to-speech/{voice}/streaming` and bills per character; reply text is sent to Volcengine. Without a key, everything stays local.

Keep `sherpa-onnx-node` on 1.x (`1.13.8` pinned here): 2.0.4 ignores `dataDir` and silently drops out-of-lexicon words such as `NixOS` and `tokenizer`.

`index.ts` and `web/server.mjs` share backend selection through `synthesis/index.mjs`.
Native diagnostics go to `<Pi agent directory>/read-aloud.log` (normally `~/.pi/agent/read-aloud.log`), mode 0600.

## Install

### Standard Linux (non-NixOS)

1. Install `mpv` with your system package manager (needed for terminal playback; PI WEB playback uses browser Web Audio instead).
2. Install the package with Pi:

   ```sh
   pi install git:github.com/xieby1/pi-read-aloud
   ```

   Pi runs `npm install` inside `~/.pi/agent/git/github.com/xieby1/pi-read-aloud` and loads `index.ts` via `package.json`.
3. Download the Kokoro model (~330 MB archive, SHA256 verified) into `~/.pi/models/tts/kokoro-multi-lang-v1_1`:

   ```sh
   node ~/.pi/agent/git/github.com/xieby1/pi-read-aloud/scripts/install-kokoro-model.mjs
   ```

4. Restart Pi (or run `/reload`). Set `PI_READ_ALOUD_MODEL_DIR` if you keep the model somewhere else.

PI WEB discovers the `piWeb.plugins` declaration of installed Pi packages automatically. To install as a local plugin directory instead, link or copy the package (after `npm install --omit=dev`) to `~/.local/state/pi-web/plugins/pi-read-aloud` and restart `pi-web-sessiond`.

### NixOS

Prebuilt `sherpa-onnx` binaries installed by plain `npm` cannot load against the NixOS glibc loader without ELF patching, so use the Nix build, which applies `autoPatchelfHook` and installs the pinned model plus `mpv-unwrapped`:

```nix
# In your Home Manager configuration (npins or fetchTarball pin of this repo):
imports = [ /path/to/pi-read-aloud/module.nix ];
```

`module.nix` links the package into `~/.pi/agent/extensions/pi-read-aloud` and `~/.local/state/pi-web/plugins/pi-read-aloud`, and links the model at `~/.pi/models/tts/kokoro-multi-lang-v1_1`. It only activates on `x86_64-linux` and `aarch64-linux` and does not touch Pi `settings.json`. Activate Home Manager, then restart Pi or run `/reload`.

## Backends and configuration

Environment variables (read by both the CLI extension and the PI WEB server):

| Variable | Effect |
| --- | --- |
| `VOLCENGINE_TTS_API_KEY` | Use Doubao when non-empty. Falls back to the key file `~/Gist/Vault/AI/volcengine/tts.txt` if unset. |
| `VOLCENGINE_TTS_VOICE` | Doubao speaker ID. Default: `multi_female_tuanzi_v3_uranus_bigtts` (团子 3.0). |
| `VOLCENGINE_TTS_SPEED` | Doubao `voice_settings.speed` (0.5–2.0). Default: `1.2`. |
| `PI_READ_ALOUD_MODEL_DIR` | Override Kokoro model directory. Default: `~/.pi/models/tts/kokoro-multi-lang-v1_1`. |

Optional JSON config file `~/.pi/agent/pi-read-aloud.json` (or `$PI_CODING_AGENT_DIR/pi-read-aloud.json`):

```json
{
  "tutorShortcut": true
}
```

- `tutorShortcut` (default `false`): registers **Alt+C** and subscribes to `language-tutor:review` for reading `pi-language-tutor` corrections. Off by default so it never claims a shortcut on machines without that integration.

## PI WEB

When installed, the plugin shows a **Read aloud** action beside assistant replies.
Click the same reply's action to start, pause, or resume at the current position.
While playing or paused, **Pause/Resume reading** and **Stop reading** appear together beside **Auto read aloud**.
Stopping cancels the current audio request and discards the playback position without stopping the agent or changing auto-read.
Clicking the same reply again starts from the beginning and reuses cached audio.
Both controls disappear when playback ends. Choosing another reply discards the old position and starts the selected reply.
Audio is synthesized on the server and streamed through PI WEB's authenticated plugin resource endpoint as raw 24 kHz mono s16le PCM (`application/octet-stream`), then played with the browser's Web Audio API.
The Doubao key remains on the server. Manual playback sends the text in a bounded `speech.start` request.
Each `speech.read` request identifies a job and its next chunk index, never the reply text.
The browser prefetches at most one chunk ahead. Pausing suspends the audio clock and prevents further requests.
An in-flight chunk can still finish and incur charges; resuming reuses the buffered audio.
Tabs share one synthesizer, but each reply keeps its own playback position.
The server keeps the 16 most recently used unfinished reads separately from up to 16 unstarted jobs, so skipped notifications do not evict paused replies.
The web plugin reuses the same Markdown filtering, symbol filtering and chunking as the CLI.
The **Auto read aloud** speaker beside Send starts off. Click it to enable automatic playback in this tab.
The toggle follows the selected session on the same machine and resets on page reload.
Switching sessions stops playback. The auto-read toggle controls future replies without interrupting current playback.
Replies arriving while paused are skipped, not queued.
Only the final successful assistant reply is read when Pi settles after tools, retries and queued continuations.
Opening a session or reconnecting never replays history. Replies completed while disconnected are skipped.
With Doubao configured, automatic playback sends the filtered reply text to Volcengine at the same per-character rates as manual playback.

PI WEB v5 has no composer button slot. The plugin inserts the button into `prompt-editor` and invokes the registered **Toggle auto read aloud** action, also available in the Actions palette.
The Pi extension publishes the final reply on `pi-read-aloud:reply`. The server subscribes through `pi-session-events` and sends only the entry ID, job ID and chunk count over the browser channel.
A browser plugin can also dispatch a `window` CustomEvent `pi-read-aloud:speak` with `detail: { id?, text }` to read a specific text (such as a language-tutor correction) through the same player and composer pause/stop controls, independent of auto-read.

After changing the web plugin, restart `pi-web-sessiond` and reload the browser. Ordinary CLI extension changes still use `/reload`.

## Controls

- **Alt+R:** idle → read the latest completed, speakable assistant reply; reading → pause the current reply, even if a newer reply exists; paused → resume the same reply, or replace it if a newer reply exists.
- **Alt+C (only when `"tutorShortcut": true` in `pi-read-aloud.json`):** read the latest `language-tutor:review` event payload (`{ id, text }`, from an external tutor integration such as a patched `pi-language-tutor`). It starts speech even while another reply is being read; pause/resume/stop with Alt+R or `/voice-speak-stop`. An empty text or a session-tree jump clears it.
- **`/voice-speak`:** wait for the agent to settle, then read its latest reply.
- **`/voice-speak text`:** read supplied text immediately.
- **`/voice-speak-stop`:** stop playback and cancel any read command still waiting for the agent.

Reply identity is the session entry ID, not text equality.
Only persisted assistant text from the current branch is selected; thinking, tool output, failed/aborted messages and code blocks are excluded.
Markdown is tokenized with `marked`: nested lists and link labels are read, inline names are preserved, and table cells are separated by pauses.
Symbols `_` and `/` in prose and inline names become spaces, so `foo_bar` and `usr/cli` are read as words by both backends.
The first chunk is capped at 40 UTF-16 code units to start playback sooner, subsequent chunks at 100.
Long sentences split preferentially at clause boundaries, then spaces, without splitting surrogate pairs.
Pause during synthesis holds the completed audio until resume and prevents further synthesis while paused.

Playback does not display a footer status; failures use Pi notifications, never direct terminal output.
Session shutdown/reload/switch closes both processes; tree navigation stops the current read.
CLI narration remains manual. Loading the extension and completing an agent run start no local audio processes.
Fcitx5 vinput is unaffected.

## Synthesis

`synthesis/doubao.mjs` exposes `Doubao({ apiKey, voice, speed?, endpoint?, fetch? })` with the same `synthesize(text, { signal })` contract.
It requests mono 24 kHz PCM, decodes base64 `audio` events until `final`, and converts s16le to float samples; `error` events and HTTP failures reject with the server message.
Aborting cancels the stream.

`synthesis/cache.mjs` wraps the selected backend in `synthesis/index.mjs` with an in-memory 64 MiB LRU cache keyed by chunk text (~11 minutes of 24 kHz mono float32 PCM).
Replaying recent replies in the CLI or PI WEB avoids re-synthesizing or re-billing; failed/aborted chunks are never cached, nothing is written to disk, and `close()` clears the cache.

`synthesis/kokoro/index.mjs` exposes `Kokoro({ modelDir, logPath })`, `synthesize(text, { signal })` and `close()`.
A request accepts at most 600 UTF-16 code units; only one request may be active.
The caller splits longer replies instead of retaining an entire reply's audio.

`synthesis/kokoro/worker.mjs` is the only process that loads sherpa-onnx.
It keeps the model warm across requests and returns mono 24 kHz float samples over IPC.
After five minutes without synthesis the backend releases the worker, even if playback is paused.
This does not discard buffered audio or change the playback position; the next synthesis reloads the model.
Its stdout/stderr go directly to the specified append-only log, created with mode 0600.
The log may contain text/phonemes from the reply; it is not a general Pi stderr log.
Known native pronunciation diagnostics remain in the log without modifying the model.

Cancellation terminates the private worker and discards the current chunk; the next request reloads the model.
`close()` rejects active work and waits for children to exit; a worker also exits when its parent disconnects.
Synthesis failures and unexpected worker exits reject normally instead of crashing Pi.

## Playback

`cli/player.mjs` owns one mpv process per reply.
Mono float PCM arrives through stdin; JSON commands and acknowledgements use inherited fd 3, with no public socket.
`write()` applies backpressure, `setPaused()` waits for mpv's acknowledgement, and `end()` waits until the last audio finishes.
`stop()` rejects pending work and reaps the process.
A player can start paused, so a pause during synthesis never leaks the first audio.
mpv configuration files and terminal input are disabled; read-ahead is capped at 256 KiB.
Player diagnostics are captured and bounded, not printed into Pi.

## Verification

From a checkout of this repository:

```sh
nix-build check.nix --no-out-link
```

The check builds the native npm dependency with Nix ELF fixups and runs under a disposable HOME.
It exercises actual Chinese, English and mixed-language synthesis, checks finite audible samples, proves native diagnostics stay out of the parent terminal and native libraries stay out of the parent process, verifies model reuse, and tests cancellation, shutdown, worker crashes and recovery.
Playback tests use actual mpv with `--ao=null`: its real playback clock must freeze/resume, a paused write must apply backpressure, EOF must finish cleanly, and cancellation must reap the process without uncaught socket errors.
Control tests cover newer replies (including identical text with different IDs), pause during synthesis, rapid controls, cleanup and failures.
The installed Pi loader also runs the registered commands/shortcut through actual native synthesis and mpv, checking empty startup, cancelled idle waits, branch changes, explicit speech, stop and shutdown with clean parent output.
A separate real Pi RPC process verifies slash-command dispatch without starting an LLM run, session replacement, active-playback shutdown on stdin EOF, child-process reaping, valid JSONL output and empty stderr.
