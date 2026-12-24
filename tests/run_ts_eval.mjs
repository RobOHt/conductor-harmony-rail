import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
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

  // Questions nothing covers must be refused, and the rest must reach the right recipe or clause.
  // Report on stderr because verify_parity.py parses stdout as JSON.
  const state = engine.getInitialPortfolioState();
  const want = JSON.parse(readFileSync(path.join(__dirname, 'question_matching.json'), 'utf8'));
  const answered = [
    ...want.recipeRefuses.filter((q) => engine.compileAndRunRecipe(state, 'director', q).ok),
    ...want.playbookAbstains.filter((q) => !engine.askPlaybook(state, q).abstained),
  ];
  const wrongClause = Object.entries(want.playbookAnswers).filter(
    ([q, id]) => engine.askPlaybook(state, q).citations[0]?.clauseId !== id,
  );
  const broken = engine
    .getRecipePresets()
    .filter((p) => !engine.compileAndRunRecipe(state, 'director', p.query).ok);
  if (answered.length || wrongClause.length || broken.length) {
    console.error('Question matching failed', { answered, wrongClause, broken: broken.map((p) => p.id) });
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
