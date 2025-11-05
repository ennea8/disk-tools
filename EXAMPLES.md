# Usage Examples

This document provides practical examples for common use cases of disk-tools.

## Scenario 1: Cleaning Development Projects

You have a directory with multiple projects and want to free up disk space by removing all temporary build artifacts:

```bash
# Preview what will be deleted
pnpm dev clean ~/Projects --dry-run

# Actually delete the temporary directories
pnpm dev clean ~/Projects

# Only delete node_modules and target directories
pnpm dev clean ~/Projects --custom node_modules target
```

## Scenario 2: Backing Up a Project

Create an encrypted backup of your project before making major changes:

```bash
# Create encrypted archive
pnpm dev archive create ~/Projects/my-app -o ~/Backups/my-app-backup.zip.enc -p "MySecurePassword123"

# Later, restore from backup
pnpm dev archive extract ~/Backups/my-app-backup.zip.enc -o ~/Projects/my-app-restored -p "MySecurePassword123"
```

## Scenario 3: Secure File Transfer

You need to send files to a colleague securely:

```bash
# Create encrypted archive
pnpm dev archive create ./sensitive-docs -o transfer.zip.enc -p "SharedSecret2024"

# Share the .zip.enc file via email/cloud
# Colleague extracts with same password
pnpm dev archive extract transfer.zip.enc -o ./received-docs -p "SharedSecret2024"
```

## Scenario 4: Remote Backup to Server

Backup your local data to a remote server:

```bash
# Initial sync
pnpm dev sync ~/Documents user@backup-server.com:~/backups/documents

# Sync with deletion (mirror mode)
pnpm dev sync ~/Documents user@backup-server.com:~/backups/documents --delete

# Sync excluding large files
pnpm dev sync ~/Documents user@backup-server.com:~/backups/documents -e "*.mp4" -e "*.zip" -e node_modules
```

## Scenario 5: Local Directory Synchronization

Keep two local directories in sync:

```bash
# Sync from external drive to local
pnpm dev sync /Volumes/ExternalDrive/Projects ~/Projects

# Preview changes before syncing
pnpm dev sync /Volumes/ExternalDrive/Projects ~/Projects --dry-run
```

## Scenario 6: Combined Workflow

Clean, archive, and backup a project:

```bash
# Step 1: Clean build artifacts before archiving
pnpm dev clean ~/Projects/my-app

# Step 2: Create encrypted archive
pnpm dev archive create ~/Projects/my-app -o ~/Backups/my-app-$(date +%Y%m%d).zip.enc -p "BackupPass123"

# Step 3: Sync backups to remote server
pnpm dev sync ~/Backups user@server.com:~/project-backups
```

## Scenario 7: Cleaning Multiple Project Types

Different projects have different temporary directories:

```bash
# For a mixed project directory with Node.js, Rust, and Next.js projects
pnpm dev clean ~/AllProjects --dry-run

# Custom clean for specific build outputs
pnpm dev clean ~/MyProjects --custom dist build out .next target
```

## Scenario 8: Automated Backup Script

Create a shell script for automated backups:

```bash
#!/bin/bash
# backup-script.sh

PROJECT_DIR="$HOME/Projects/important-project"
BACKUP_DIR="$HOME/Backups"
DATE=$(date +%Y%m%d-%H%M%S)
PASSWORD="YourSecurePassword"

echo "Creating backup of $PROJECT_DIR..."

# Clean temporary files first
pnpm dev clean "$PROJECT_DIR"

# Create encrypted archive
pnpm dev archive create "$PROJECT_DIR" \
  -o "$BACKUP_DIR/backup-$DATE.zip.enc" \
  -p "$PASSWORD"

# Sync to remote server
pnpm dev sync "$BACKUP_DIR" user@backup-server.com:~/backups

echo "Backup complete: backup-$DATE.zip.enc"
```

## Tips and Best Practices

### Clean Command

- Always use `--dry-run` first to preview what will be deleted
- Use `--custom` to target specific directories if you have unique build setups
- Run periodically to keep disk space free

### Archive Command

- Use strong passwords for encryption
- Keep passwords in a password manager, not in scripts
- Test extraction immediately after creation to ensure archive is valid
- Consider compressing large archives before transferring

### Sync Command

- Use `--dry-run` to preview changes before actual sync
- Use `--delete` carefully - it will remove files from destination
- Exclude unnecessary files with `-e` to save bandwidth and time
- For remote syncs, ensure SSH key authentication is set up for seamless operation
- Use `--verbose` for debugging sync issues

### Security Notes

- Never commit passwords to version control
- Use environment variables for passwords in scripts:
  ```bash
  pnpm dev archive create ./data -o backup.zip.enc -p "$BACKUP_PASSWORD"
  ```
- Rotate encryption passwords periodically
- Store backups in multiple locations
