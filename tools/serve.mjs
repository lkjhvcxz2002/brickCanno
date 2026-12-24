import { context } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { networkInterfaces } from 'node:os';

// Both the development server and the smoke test serve the original ES modules.
export async function serveGame(port, { host = '127.0.0.1' } = {}) {
  const server = await context({});
  try {
    const address = await server.serve({
      servedir: fileURLToPath(new URL('../dist/', import.meta.url)),
      host,
      port
    });
    return { url: `http://127.0.0.1:${address.port}/`, close: () => server.dispose() };
  } catch (error) {
    await server.dispose();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }
  const lan = process.argv.includes('--lan');
  const server = await serveGame(port, { host: lan ? '0.0.0.0' : '127.0.0.1' });
  console.log(`本機預覽 ${server.url} （Ctrl+C 結束）`);
  if (lan) {
    for (const [name, addresses] of Object.entries(networkInterfaces())) {
      for (const address of addresses ?? []) {
        if (address.family === 'IPv4' && !address.internal) {
          console.log(`${name}：http://${address.address}:${port}/`);
        }
      }
    }
  }
}
