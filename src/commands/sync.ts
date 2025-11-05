import { Command } from 'commander';
import { spawn } from 'child_process';
import { stat } from 'fs/promises';
import { logger } from '../utils/logger.js';
import chalk from 'chalk';

interface SyncOptions {
  delete?: boolean;
  dryRun?: boolean;
  exclude?: string[];
  verbose?: boolean;
}

async function syncDirectory(
  sourcePath: string,
  destination: string,
  options: SyncOptions
): Promise<void> {
  // Verify source exists
  try {
    const stats = await stat(sourcePath);
    if (!stats.isDirectory()) {
      throw new Error('Source must be a directory');
    }
  } catch (error: any) {
    throw new Error(`Source directory not found: ${sourcePath}`);
  }

  // Ensure source path ends with / for rsync
  const source = sourcePath.endsWith('/') ? sourcePath : `${sourcePath}/`;

  // Build rsync arguments
  const args: string[] = [
    '-avz', // archive, verbose, compress
    '--progress',
  ];

  if (options.delete) {
    args.push('--delete');
  }

  if (options.dryRun) {
    args.push('--dry-run');
    logger.warn('DRY RUN - No files will be transferred');
  }

  if (options.exclude && options.exclude.length > 0) {
    options.exclude.forEach(pattern => {
      args.push('--exclude', pattern);
    });
  }

  args.push(source, destination);

  logger.info(`Syncing: ${source} -> ${destination}`);
  
  if (options.exclude && options.exclude.length > 0) {
    logger.info(`Excluding: ${options.exclude.join(', ')}`);
  }

  logger.startSpinner('Starting sync...');

  return new Promise((resolve, reject) => {
    const rsync = spawn('rsync', args);

    let lastProgress = '';
    let fileCount = 0;

    rsync.stdout.on('data', (data: Buffer) => {
      const output = data.toString();
      const lines = output.split('\n');
      
      lines.forEach(line => {
        if (options.verbose) {
          logger.info(line);
        }
        
        // Parse progress
        if (line.includes('to-chk=')) {
          lastProgress = line;
          fileCount++;
          logger.updateSpinner(`Syncing... ${fileCount} files processed`);
        }
      });
    });

    rsync.stderr.on('data', (data: Buffer) => {
      const error = data.toString().trim();
      if (error) {
        logger.warn(error);
      }
    });

    rsync.on('close', (code: number) => {
      if (code === 0) {
        logger.stopSpinner(true, 'Sync completed successfully');
        resolve();
      } else {
        logger.stopSpinner(false, 'Sync failed');
        reject(new Error(`rsync exited with code ${code}`));
      }
    });

    rsync.on('error', (error: Error) => {
      logger.stopSpinner(false, 'Sync failed');
      if (error.message.includes('ENOENT')) {
        reject(new Error('rsync not found. Please install rsync first.'));
      } else {
        reject(error);
      }
    });
  });
}

export function registerSyncCommand(program: Command): void {
  program
    .command('sync')
    .description('Synchronize directory to remote location using rsync')
    .argument('<source>', 'Source directory path')
    .argument('<destination>', 'Destination path (user@host:/path or local path)')
    .option('-d, --delete', 'Delete files in destination that do not exist in source', false)
    .option('--dry-run', 'Preview what would be transferred without actually syncing', false)
    .option('-e, --exclude <patterns...>', 'Exclude patterns (e.g., "*.log" "node_modules")')
    .option('-v, --verbose', 'Show detailed output', false)
    .action(async (
      source: string,
      destination: string,
      options: SyncOptions
    ) => {
      try {
        await syncDirectory(source, destination, options);
        
        if (!options.dryRun) {
          logger.success('Directory synchronized successfully!');
        }
      } catch (error: any) {
        logger.error(`Sync failed: ${error.message}`);
        process.exit(1);
      }
    });
}
