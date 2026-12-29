import { createServer } from 'node:http';
import { once } from 'node:events';

// Offline Doubao HTTP stub serving 4 seconds of PCM silence so tests can drive real mpv playback.
export async function startTtsStub() {
  const pcm = Buffer.alloc(24000 * 2 * 4).toString('base64');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`{"event":"audio","audio":"${pcm}"}\n{"event":"final","is_final":true}\n`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections?.();
      return new Promise(resolve => server.close(resolve));
    },
  };
}
