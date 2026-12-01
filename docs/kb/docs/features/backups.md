---
title: Backups
description: Export, schedule, encrypt, and restore Tracker Tracker backups.
---

# Backups

Tracker Tracker backs up your configuration and history. Back up manually whenever you want, or set up automatic scheduled backups. Both save to the server's storage path. A manual backup downloads to your browser only if that write fails.

## What Gets Backed Up

| Item                                                            | Backed up? | Notes                                           |
| --------------------------------------------------------------- | ---------- | ----------------------------------------------- |
| App settings (poll intervals, proxy, notifications, TOTP state) | ✓          | Encrypted                                       |
| Trackers and configurations                                     | ✓          | All metadata                                    |
| Upload/download history (snapshots)                             | ✓          | Full time-series                                |
| Download client configurations                                  | ✓          | Encrypted (credentials)                         |
| Prowlarr instances                                              | ✓          | Encrypted (API key); indexer list is re-read    |
| Tag groups & notification targets                               | ✓          | All destinations                                |
| **Your login password**                                         | ✗          | Never exported; use current password to restore |
| **Encryption salt**                                             | ✓          | Used on restore; yours is never replaced        |
| **Failed login counters**                                       | ✗          | Reset to zero on restore                        |
| Transient state (last poll time, errors, cached torrents)       | ✗          | Not persisted                                   |
| Encrypted scheduler key                                         | ✗          | Destination-specific; cleared on restore        |
| Today at a Glance daily history                                 | ✗          | Rebuilt from the restored snapshots             |
| Today at a Glance top uploaders and downloaders                 | ✗          | Per-torrent history, so it starts fresh         |
| Notification delivery history                                   | ✗          | Not included                                    |
| Migration ledger (`schema_migrations`)                          | ✗          | Destination-owned; never exported or restored   |
| Worker leases / in-flight delivery state                        | ✗          | Not stored; only durable cooldown state exists  |
| Notification delivery state (cooldowns/snoozes)                 | ✓          | v2 only; durable dedupe state                   |
| Daily tracker and torrent checkpoints                           | ✓          | v2 only; history, not derived on restore        |

Sensitive values (API tokens, client credentials, proxy passwords, webhook URLs, TOTP secrets) remain encrypted in the backup file.

## Backup File Format

New backups use **format v2**. Manual exports and scheduled backups use the same
contract. The header includes version, creation time, instance URL, and data
counts to confirm you're restoring the right file. v2 adds notification delivery
state and daily tracker/torrent checkpoints.

Older **v1** files remain importable. They do not contain that durable history,
so a v1 restore leaves those tables empty instead of inventing past deliveries
or daily values. The restore response and logs report that history as
unavailable. After a v1 restore, notification cooldowns restart from the restore
point: a notification that was suppressed before the backup may fire once.
Restoring an older backup cannot prove what was delivered after it was taken, so
exactly-once delivery across a restore is not claimed.

## Encrypted Backups (.ttbak)

Add an extra encryption layer to any backup. Set the password in **Settings → Backups**. It's separate from your login password. Each backup generates a random key, so two backups with the same password produce different ciphertext.

This is useful if you store backups in cloud storage, send them offsite, or anywhere you don't want the raw config readable.

## Exporting a Backup Manually

Go to **Settings → Backups** and click **Export Now**. Manual exports are saved to the storage path on the server and appear in Recent Backups. Your browser downloads the file only if the write to disk fails.

![Backup export and restore UI](../assets/images/backups-exportAndRestore.png)

## Scheduled Backups

Scheduled backups run automatically at **03:00 server time**.

| Frequency | When it runs                     |
| --------- | -------------------------------- |
| Daily     | Every day at 03:00               |
| Weekly    | Every Monday at 03:00            |
| Monthly   | First day of each month at 03:00 |

They save to the storage path you set in **Settings → Backups** and show up in your backup history.

### Retention

Set a retention count from 1 to 365 (default 14). Once exceeded, the oldest backups are deleted.

## Restoring a Backup

### Before you start

- Your **current login password** (for confirmation)
- For `.ttbak` encrypted backups, the backup password

### Size limit

Restore takes backup files up to 400 MB. A reverse proxy in front of the app can have its own upload limit, so set it a little above 400 MB to leave room for the rest of the form. Nginx allows 1 MB unless you set `client_max_body_size`, as the [Nginx example](../getting-started/docker-config.md#reverse-proxy-examples) does.

The app stops receiving an upload after five minutes, so restore a large backup from a computer on the same network as the server. Behind Nginx this limit doesn't apply, because Nginx receives the whole upload before passing it on.

Restoring needs free memory of about nine times the backup's size, so about 3.6 GB for a 400 MB backup.

### What happens during restore

1. The complete backup file is validated, including versions, row shapes, counts and relationships
2. The restore takes a database-wide lock so background pollers and another app instance cannot write during replacement
3. All existing application data is deleted inside one transaction
4. Backup data is written in dependency order; tracker, client and notification ids are remapped
5. If the backup is from a different instance, encrypted fields are automatically re-encrypted for your current password
6. Any validation, decryption or insert failure rolls the whole transaction back; the previous data remains
7. Failed login attempts reset to zero
8. **Your login password stays the same.** You stay logged in.

The migration ledger belongs to the destination instance. It is never exported,
deleted or restored from backup content.

Tracker polling, client polling and scheduled backups skip their next cycle
while the restore lock is held in any instance, then resume after commit or
rollback. The scheduler key is destination-specific and is not backup data; it
is cleared during restore, so polling restarts immediately but needs the next
login to survive a process restart. No schema DDL or migration command is run
from backup content.

### Cross-instance restores

Restoring from a different Tracker Tracker instance with a different password? The app re-encrypts sensitive fields automatically. If a field can't be re-encrypted (i.e., the backup was encrypted with an unknown password), it's cleared. For TOTP, the restore screen tells you if 2FA is disabled, so re-enable it after restoring.

!!! warning "TOTP after a cross-instance restore"
    If 2FA was active but can't be carried over, it'll be disabled. Re-enroll in **Settings → General** after the restore.

![Backup configuration: encryption, scheduling, and storage path](../assets/images/backups-configuration.png)

## Settings Reference

| Setting           | Default | Description                                                 |
| ----------------- | ------- | ----------------------------------------------------------- |
| Scheduled backups | Off     | Enable automatic backups on a schedule                      |
| Frequency         | Daily   | How often to run: daily, weekly, or monthly                 |
| Retention count   | 14      | How many backups to keep (1 to 365)                         |
| Encrypt backups   | Off     | Add an extra encryption layer to manual and scheduled backups (.ttbak) |
| Storage path      | n/a     | Server directory where manual and scheduled backups are saved |
