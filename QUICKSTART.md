# Quick Start Guide

Get started with disk-tools in 5 minutes.

## Installation

```bash
cd disk-tools
pnpm install
```

## Test the Commands

### 1. Test Clean Command

```bash
# Create a test directory structure
mkdir -p test-demo/project1/node_modules
mkdir -p test-demo/project2/.next
echo "test" > test-demo/project1/node_modules/package.json
echo "cache" > test-demo/project2/.next/cache.json

# Preview what will be cleaned (dry run)
pnpm dev clean test-demo --dry-run

# Actually clean
pnpm dev clean test-demo

# Cleanup
rm -rf test-demo
```

### 2. Test Archive Command

```bash
# Create test data
mkdir -p test-data
echo "Secret file 1" > test-data/file1.txt
echo "Secret file 2" > test-data/file2.txt

# Create encrypted archive
pnpm dev archive create test-data -o my-archive.zip.enc -p testpass123

# Extract archive
pnpm dev archive extract my-archive.zip.enc -o restored-data -p testpass123

# Verify contents
cat restored-data/file1.txt

# Cleanup
rm -rf test-data restored-data my-archive.zip.enc
```

### 3. Test Sync Command (Local)

```bash
# Create source and destination
mkdir -p sync-source sync-dest
echo "File 1" > sync-source/file1.txt
echo "File 2" > sync-source/file2.txt

# Sync with dry run
pnpm dev sync sync-source sync-dest --dry-run

# Actually sync
pnpm dev sync sync-source sync-dest

# Verify
ls -la sync-dest

# Cleanup
rm -rf sync-source sync-dest
```

## Build and Use Production Version

```bash
# Build
pnpm build

# Test production build
node dist/index.js --help

# Run production command
node dist/index.js clean /path/to/clean --dry-run
```

## Common Use Cases

### Clean All Projects in a Directory

```bash
pnpm dev clean ~/Projects --dry-run
pnpm dev clean ~/Projects
```

### Create Encrypted Backup

```bash
pnpm dev archive create ~/important-folder -o backup.zip.enc -p "SecurePass123"
```

### Sync to Remote Server

```bash
# Make sure you have SSH access set up
pnpm dev sync ~/local-folder user@server.com:~/remote-folder
```

## Next Steps

- Read [README.md](README.md) for complete documentation
- Check [EXAMPLES.md](EXAMPLES.md) for more usage scenarios
- Explore the source code in `src/commands/` to understand implementation

## Troubleshooting

### Command Not Found

Make sure you're in the project directory:
```bash
cd /Users/kx/Desktop/disk-tools
```

### Sync Fails

Ensure `rsync` is installed:
```bash
# macOS (usually pre-installed)
rsync --version

# If not installed on Linux
sudo apt-get install rsync  # Ubuntu/Debian
sudo yum install rsync      # CentOS/RHEL
```

### Build Errors

Clean and reinstall:
```bash
rm -rf node_modules dist
pnpm install
pnpm build
```
