import fs from 'node:fs';
import path from 'node:path';

const outFile = path.resolve(process.cwd(), 'api', 'index.mjs');
const entryFile = path.resolve(process.cwd(), 'server', 'vercelEntry.ts');

let esbuildModule;
try {
  esbuildModule = await import('esbuild');
} catch {
  if (fs.existsSync(outFile)) {
    console.log('esbuild not available; keeping prebuilt api/index.mjs');
    process.exit(0);
  }
  throw new Error('esbuild is required to generate api/index.mjs');
}

await esbuildModule.build({
  entryPoints: [entryFile],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: outFile,
});

console.log('Built api/index.mjs successfully');
