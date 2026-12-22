import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const entryPoint = path.join(rootDir, 'src', 'engine', 'index.ts');

async function main() {
  const result = await build({
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    logLevel: 'silent',
  });

  const bundledCode = result.outputFiles[0].text;
  const dataUrl =
    'data:text/javascript;base64,' + Buffer.from(bundledCode, 'utf8').toString('base64');
  const engine = await import(dataUrl);
  const summary = engine.runEvalSuite60();

  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  if (summary.total !== 60 || summary.failed !== 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
