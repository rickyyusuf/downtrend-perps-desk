// Downtrend Perps Desk sandbox entrypoint (Node 22, standard library only).
// The live perps bot runs on the entrant's own machine (node/bot.mjs);
// this offline sandbox step only hands the bind receipt to the grader by
// copying PREDICTED.json from the repository root into /output.

import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const sourceDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const receiptName = 'PREDICTED.json';

mkdirSync(outputDir, { recursive: true });
try {
  copyFileSync(join(sourceDir, receiptName), join(outputDir, receiptName));
} catch (err) {
  console.error(`bind receipt copy failed: ${(err as Error).message}`);
  process.exit(1);
}
