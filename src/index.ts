#!/usr/bin/env node

import { Command } from 'commander';
import { registerCleanCommand } from './commands/clean.js';
import { registerArchiveCommand } from './commands/archive.js';
import { registerSyncCommand } from './commands/sync.js';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read package.json for version
let version = '1.0.0';
try {
  const packagePath = join(__dirname, '../package.json');
  const packageJson = JSON.parse(readFileSync(packagePath, 'utf-8'));
  version = packageJson.version;
} catch (error) {
  // Use default version if package.json cannot be read
}

const program = new Command();

program
  .name('disk-tools')
  .description('Modular disk management tools')
  .version(version);

// Register all command modules
registerCleanCommand(program);
registerArchiveCommand(program);
registerSyncCommand(program);

// Parse command line arguments
program.parse(process.argv);

// Show help if no command is provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
