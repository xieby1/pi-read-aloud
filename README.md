# Pi read aloud

Pi extension and [PI WEB](https://github.com/jmfederico/pi-web) plugin that read assistant replies aloud with **Doubao Seed TTS 3.0** (cloud).

It streams over JSONL HTTP `POST https://voice.cn-beijing.volces.com/api/v3/text-to-speech/{voice}/streaming` and bills per character; reply text is sent to Volcengine. A Volcengine API key is required. Terminal playback requires `mpv`.

`index.ts` and `web/server.mjs` share backend creation through `synthesis/index.mjs`.

## Install

### Standard Linux (non-NixOS)

1. Install `mpv` with your system package manager (needed for terminal playback; PI WEB playback uses browser Web Audio instead).
2. Install the package with Pi:

   ```sh
   pi install git:github.com/xieby1/pi-read-aloud
   ```

   Pi runs `npm install` inside `~/.pi/agent/git/github.com/xieby1/pi-read-aloud` and loads `index.ts` via `package.json`.
3. Configure your Volcengine API key (see the table below) and restart Pi (or run `/reload`).

PI WEB discovers the `piWeb.plugins` declaration of installed Pi packages automatically. To install as a local plugin directory instead, link or copy the package (after `npm install --omit=dev`) to `~/.local/state/pi-web/plugins/pi-read-aloud` and restart `pi-web-sessiond`.

### NixOS

The Home Manager module installs the Nix-built package plus `mpv-unwrapped`:

```nix
# In your Home Manager configuration (npins or fetchTarball pin of this repo):
imports = [ /path/to/pi-read-aloud/module.nix ];
```

`module.nix` links the package into `~/.pi/agent/extensions/pi-read-aloud` and `~/.local/state/pi-web/plugins/pi-read-aloud`. It only activates on `x86_64-linux` and `aarch64-linux` and does not touch Pi `settings.json`. Activate Home Manager, then restart Pi or run `/reload`.

## Backends and configuration

Environment variables (read by both the CLI extension and the PI WEB server):

| Variable | Effect |
| --- | --- |
| `VOLCENGINE_TTS_API_KEY` | Volcengine API key. Falls back to the key file `~/Gist/Vault/AI/volcengine/tts.txt` if unset; without either, speech requests fail with an error. |
| `VOLCENGINE_TTS_VOICE` | Doubao speaker ID. Default: `multi_female_tuanzi_v3_uranus_bigtts` (团子 3.0). |
| `VOLCENGINE_TTS_SPEED` | Doubao `voice_settings.speed` (0.5–2.0). Default: `1.2`. |
| `VOLCENGINE_TTS_ENDPOINT` | Override the TTS endpoint base URL (used by offline tests). |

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
Automatic playback sends the filtered reply text to Volcengine at the same per-character rates as manual playback.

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
Symbols `_` and `/` in prose and inline names become spaces, so `foo_bar` and `usr/cli` are read as words.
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

`synthesis/cache.mjs` wraps Doubao in `synthesis/index.mjs` with an in-memory 64 MiB LRU cache keyed by chunk text (~11 minutes of 24 kHz mono float32 PCM).
Replaying recent replies in the CLI or PI WEB avoids re-synthesizing or re-billing; failed/aborted chunks are never cached, nothing is written to disk, and `close()` clears the cache.

Cancellation aborts the in-flight HTTP stream and discards the current chunk.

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

The check builds the pure-JS npm package and runs under a disposable HOME with no external network access.
It tests Doubao streaming decoding, API-key validation and caching, and runs the Pi loader and RPC tests against a local Doubao HTTP stub (`tts-stub.mjs`) so no real API calls or characters are billed.
Playback tests use actual mpv with `--ao=null`: its real playback clock must freeze/resume, a paused write must apply backpressure, EOF must finish cleanly, and cancellation must reap the process without uncaught socket errors.
Control tests cover newer replies (including identical text with different IDs), pause during synthesis, rapid controls, cleanup and failures.
The installed Pi loader also runs the registered commands/shortcut through the Doubao stub and mpv, checking empty startup, cancelled idle waits, branch changes, explicit speech, stop and shutdown with clean parent output.
A separate real Pi RPC process verifies slash-command dispatch without starting an LLM run, session replacement, active-playback shutdown on stdin EOF, child-process reaping, valid JSONL output and empty stderr.
