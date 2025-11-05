import { Command } from 'commander';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import archiver from 'archiver';
import unzipper from 'unzipper';
import { stat, mkdir, readFile as readFileAsync } from 'fs/promises';
import { dirname } from 'path';
import { logger } from '../utils/logger.js';
import chalk from 'chalk';

const ALGORITHM = 'aes-256-gcm';
const SALT_LENGTH = 32;
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

function deriveKey(password: string, salt: Buffer): Buffer {
  return scryptSync(password, salt, 32);
}

async function createEncryptedArchive(
  sourcePath: string,
  outputPath: string,
  password: string
): Promise<void> {
  logger.startSpinner('Creating archive...');

  // Check if source exists
  try {
    await stat(sourcePath);
  } catch (error) {
    throw new Error(`Source path does not exist: ${sourcePath}`);
  }

  // Ensure output directory exists
  const outputDir = dirname(outputPath);
  await mkdir(outputDir, { recursive: true });

  // Generate salt and IV
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const key = deriveKey(password, salt);

  // Create cipher
  const cipher = createCipheriv(ALGORITHM, key, iv);

  // Create archive
  const archive = archiver('zip', {
    zlib: { level: 9 }
  });

  // Create output stream
  const output = createWriteStream(outputPath);

  // Write salt and IV to the beginning of the file
  output.write(salt);
  output.write(iv);

  // Pipe: archive -> cipher -> output
  archive.pipe(cipher).pipe(output);

  let totalFiles = 0;
  archive.on('entry', () => {
    totalFiles++;
    logger.updateSpinner(`Archiving... ${totalFiles} files processed`);
  });

  // Add directory or file to archive
  const stats = await stat(sourcePath);
  if (stats.isDirectory()) {
    archive.directory(sourcePath, false);
  } else {
    archive.file(sourcePath, { name: sourcePath.split('/').pop() || 'file' });
  }

  await archive.finalize();

  return new Promise((resolve, reject) => {
    output.on('close', () => {
      // Get auth tag and append it
      const authTag = cipher.getAuthTag();
      const finalOutput = createWriteStream(outputPath, { flags: 'a' });
      finalOutput.write(authTag);
      finalOutput.end(() => {
        logger.stopSpinner(true, `Archive created: ${totalFiles} files`);
        resolve();
      });
    });
    output.on('error', reject);
    archive.on('error', reject);
  });
}

async function extractEncryptedArchive(
  archivePath: string,
  outputPath: string,
  password: string
): Promise<void> {
  logger.startSpinner('Extracting archive...');

  // Check if archive exists
  try {
    await stat(archivePath);
  } catch (error) {
    throw new Error(`Archive does not exist: ${archivePath}`);
  }

  // Ensure output directory exists
  await mkdir(outputPath, { recursive: true });

  // Read entire file to extract metadata
  const fileBuffer = await readFileAsync(archivePath);
  
  if (fileBuffer.length < SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid archive file: file too small');
  }

  // Extract salt from beginning
  const salt = fileBuffer.slice(0, SALT_LENGTH);
  
  // Extract IV after salt
  const iv = fileBuffer.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
  
  // Extract auth tag from end
  const authTag = fileBuffer.slice(-AUTH_TAG_LENGTH);
  
  // Derive key
  const key = deriveKey(password, salt);

  // Create decipher
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  // Create stream for encrypted data (between header and auth tag)
  const encryptedDataStart = SALT_LENGTH + IV_LENGTH;
  const encryptedDataEnd = fileBuffer.length - AUTH_TAG_LENGTH;
  const encryptedDataStream = createReadStream(archivePath, {
    start: encryptedDataStart,
    end: encryptedDataEnd - 1
  });

  // Pipe: encrypted data -> decipher -> unzipper
  try {
    await pipeline(
      encryptedDataStream,
      decipher,
      unzipper.Extract({ path: outputPath })
    );
    
    logger.stopSpinner(true, 'Archive extracted successfully');
  } catch (error: any) {
    if (error.message.includes('Unsupported state or unable to authenticate data')) {
      throw new Error('Decryption failed: incorrect password or corrupted archive');
    }
    throw error;
  }
}

function readBytes(stream: NodeJS.ReadableStream, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalLength = 0;

    const onData = (chunk: Buffer) => {
      chunks.push(chunk);
      totalLength += chunk.length;

      if (totalLength >= length) {
        cleanup();
        const buffer = Buffer.concat(chunks);
        resolve(buffer.slice(0, length));
      }
    };

    const onEnd = () => {
      cleanup();
      if (totalLength < length) {
        reject(new Error(`Expected ${length} bytes but got ${totalLength}`));
      }
    };

    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };

    const cleanup = () => {
      stream.removeListener('data', onData);
      stream.removeListener('end', onEnd);
      stream.removeListener('error', onError);
    };

    stream.on('data', onData);
    stream.on('end', onEnd);
    stream.on('error', onError);
  });
}

export function registerArchiveCommand(program: Command): void {
  const archive = program
    .command('archive')
    .description('Compress and encrypt directories');

  archive
    .command('create')
    .description('Create an encrypted archive')
    .argument('<source>', 'Source directory or file path')
    .option('-o, --output <path>', 'Output archive path', 'archive.zip.enc')
    .option('-p, --password <password>', 'Encryption password (required)')
    .action(async (source: string, options: { output: string; password?: string }) => {
      try {
        if (!options.password) {
          logger.error('Password is required for encryption');
          process.exit(1);
        }

        logger.info(`Creating encrypted archive from: ${source}`);
        await createEncryptedArchive(source, options.output, options.password);
        
        const stats = await stat(options.output);
        logger.success(`Archive created: ${options.output} (${formatBytes(stats.size)})`);
      } catch (error: any) {
        logger.error(`Archive creation failed: ${error.message}`);
        process.exit(1);
      }
    });

  archive
    .command('extract')
    .description('Extract an encrypted archive')
    .argument('<archive>', 'Archive file path')
    .option('-o, --output <path>', 'Output directory path', './extracted')
    .option('-p, --password <password>', 'Decryption password (required)')
    .action(async (archivePath: string, options: { output: string; password?: string }) => {
      try {
        if (!options.password) {
          logger.error('Password is required for decryption');
          process.exit(1);
        }

        logger.info(`Extracting archive: ${archivePath}`);
        await extractEncryptedArchive(archivePath, options.output, options.password);
        logger.success(`Archive extracted to: ${options.output}`);
      } catch (error: any) {
        logger.error(`Archive extraction failed: ${error.message}`);
        process.exit(1);
      }
    });
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
