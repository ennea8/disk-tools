import { Command } from 'commander';
import { readdir, stat, rm } from 'fs/promises';
import { join } from 'path';
import { logger } from '../utils/logger.js';

// Common temporary directories to clean
const TEMP_DIRS = [
  'node_modules',
  'target',        // Rust build directory
  '.next',         // Next.js build directory
  'dist',          // Build output directory
  'build',         // Build output directory
  '.cache',        // Cache directory
  'cache',         // Cache directory
  '.turbo',        // Turbo cache
  '.nuxt',         // Nuxt.js build directory
  '.output',       // Nitro output directory
  '.svelte-kit',   // SvelteKit build directory
  'out',           // Export output directory
  '.vercel',       // Vercel build directory
  '.netlify',      // Netlify build directory
];

interface CleanStats {
  foldersFound: number;
  foldersDeleted: number;
  sizeFreed: number;
  errors: string[];
}

async function getDirectorySize(dirPath: string): Promise<number> {
  let size = 0;
  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        size += await getDirectorySize(fullPath);
      } else {
        const stats = await stat(fullPath);
        size += stats.size;
      }
    }
  } catch (error) {
    // Ignore permission errors
  }
  return size;
}

async function findTempDirs(
  rootPath: string,
  dirsToFind: string[],
  maxDepth: number = 10,
  currentDepth: number = 0
): Promise<string[]> {
  const found: string[] = [];
  
  if (currentDepth >= maxDepth) {
    return found;
  }

  try {
    const entries = await readdir(rootPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      
      const fullPath = join(rootPath, entry.name);
      
      // Check if this is a temp directory
      if (dirsToFind.includes(entry.name)) {
        found.push(fullPath);
        // Don't recurse into temp directories
        continue;
      }
      
      // Recursively search subdirectories
      const subDirs = await findTempDirs(fullPath, dirsToFind, maxDepth, currentDepth + 1);
      found.push(...subDirs);
    }
  } catch (error: any) {
    // Ignore permission errors and continue
    if (error.code !== 'EACCES' && error.code !== 'EPERM') {
      logger.warn(`Error reading directory ${rootPath}: ${error.message}`);
    }
  }
  
  return found;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function cleanDirectory(
  targetPath: string,
  dryRun: boolean = false,
  customDirs: string[] = []
): Promise<CleanStats> {
  const stats: CleanStats = {
    foldersFound: 0,
    foldersDeleted: 0,
    sizeFreed: 0,
    errors: [],
  };

  const dirsToClean = customDirs.length > 0 ? customDirs : TEMP_DIRS;
  
  logger.info(`Scanning for temporary directories: ${dirsToClean.join(', ')}`);
  logger.startSpinner('Searching...');
  
  const foundDirs = await findTempDirs(targetPath, dirsToClean);
  stats.foldersFound = foundDirs.length;
  
  logger.stopSpinner(true, `Found ${stats.foldersFound} directories`);
  
  if (stats.foldersFound === 0) {
    logger.info('No temporary directories found');
    return stats;
  }

  // Calculate total size
  logger.startSpinner('Calculating sizes...');
  for (const dir of foundDirs) {
    const size = await getDirectorySize(dir);
    stats.sizeFreed += size;
  }
  logger.stopSpinner(true, `Total size: ${formatBytes(stats.sizeFreed)}`);

  if (dryRun) {
    logger.warn('DRY RUN - No files will be deleted');
    foundDirs.forEach(dir => logger.info(`Would delete: ${dir}`));
    return stats;
  }

  // Delete directories
  logger.startSpinner('Deleting directories...');
  for (const dir of foundDirs) {
    try {
      await rm(dir, { recursive: true, force: true });
      stats.foldersDeleted++;
      logger.updateSpinner(`Deleted ${stats.foldersDeleted}/${stats.foldersFound} directories`);
    } catch (error: any) {
      stats.errors.push(`Failed to delete ${dir}: ${error.message}`);
    }
  }
  logger.stopSpinner(true, `Deleted ${stats.foldersDeleted} directories`);

  return stats;
}

export function registerCleanCommand(program: Command): void {
  program
    .command('clean')
    .description('Remove temporary directories (node_modules, target, .next, cache, etc.)')
    .argument('<path>', 'Directory path to clean')
    .option('-d, --dry-run', 'Preview what would be deleted without actually deleting', false)
    .option('-c, --custom <dirs...>', 'Custom directory names to clean (space-separated)')
    .action(async (path: string, options: { dryRun: boolean; custom?: string[] }) => {
      try {
        logger.info(`Starting cleanup of: ${path}`);
        
        const stats = await cleanDirectory(path, options.dryRun, options.custom || []);
        
        console.log('\n' + chalk.bold('Summary:'));
        logger.info(`Folders found: ${stats.foldersFound}`);
        logger.info(`Folders deleted: ${stats.foldersDeleted}`);
        logger.info(`Space freed: ${formatBytes(stats.sizeFreed)}`);
        
        if (stats.errors.length > 0) {
          console.log('\n' + chalk.bold('Errors:'));
          stats.errors.forEach(err => logger.error(err));
        }
        
        if (!options.dryRun && stats.foldersDeleted > 0) {
          logger.success('Cleanup completed!');
        }
      } catch (error: any) {
        logger.error(`Cleanup failed: ${error.message}`);
        process.exit(1);
      }
    });
}

// Re-export chalk for use in this module
import chalk from 'chalk';
