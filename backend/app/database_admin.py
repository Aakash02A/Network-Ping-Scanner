"""Offline SQLite backup and restore commands for the local application."""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from app.core.config import settings


_APPLICATION_TABLES = {"scans", "scan_results", "devices", "networks"}


class DatabaseAdminError(RuntimeError):
    """A backup or restore operation could not be completed safely."""


def configured_database_path() -> Path:
    if settings.database_path:
        return Path(settings.database_path)
    return Path(__file__).resolve().parents[1] / "data" / "scanner.sqlite3"


def _readonly_connection(path: Path) -> sqlite3.Connection:
    if not path.is_file():
        raise DatabaseAdminError(f"Database file does not exist: {path}")
    try:
        connection = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True, timeout=0)
    except sqlite3.Error as exc:
        raise DatabaseAdminError(f"Could not open SQLite database {path}: {exc}") from exc
    connection.row_factory = sqlite3.Row
    return connection


def _validate_database(path: Path) -> None:
    try:
        with closing(_readonly_connection(path)) as db:
            integrity = [row[0] for row in db.execute("PRAGMA integrity_check")]
            if integrity != ["ok"]:
                raise DatabaseAdminError(
                    f"SQLite integrity check failed for {path}: {'; '.join(integrity) or 'no result'}"
                )
            tables = {
                row[0]
                for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")
            }
            missing = sorted(_APPLICATION_TABLES - tables)
            if missing:
                raise DatabaseAdminError(
                    f"File is not a recognized Network Ping Scanner database; missing tables: {', '.join(missing)}"
                )
            violations = list(db.execute("PRAGMA foreign_key_check"))
            if violations:
                raise DatabaseAdminError(
                    f"SQLite foreign key check failed for {path} ({len(violations)} violation(s))"
                )
    except sqlite3.Error as exc:
        raise DatabaseAdminError(f"Could not validate SQLite database {path}: {exc}") from exc


def _temporary_path(directory: Path, prefix: str) -> Path:
    try:
        descriptor, name = tempfile.mkstemp(prefix=prefix, suffix=".sqlite3.tmp", dir=directory)
    except OSError as exc:
        raise DatabaseAdminError(f"Could not create a temporary database in {directory}: {exc}") from exc
    os.close(descriptor)
    return Path(name)


def _snapshot(source_path: Path, destination_path: Path) -> None:
    """Copy a consistent SQLite snapshot, including committed WAL content."""
    source = None
    destination = None
    try:
        source = sqlite3.connect(str(source_path), timeout=10)
        destination = sqlite3.connect(str(destination_path), timeout=10)
        source.backup(destination, pages=256, sleep=0.05)
    except sqlite3.Error as exc:
        raise DatabaseAdminError(f"SQLite backup failed: {exc}") from exc
    finally:
        if destination is not None:
            destination.close()
        if source is not None:
            source.close()


def _restore_snapshot(source_path: Path, destination_path: Path) -> None:
    """Restore snapshot pages through SQLite's transactional backup API."""
    source = None
    destination = None
    try:
        source = sqlite3.connect(str(source_path), timeout=10)
        destination = sqlite3.connect(str(destination_path), timeout=0)
        source.backup(destination, pages=256, sleep=0.05)
    except sqlite3.Error as exc:
        raise DatabaseAdminError(f"SQLite restore failed: {exc}") from exc
    finally:
        if destination is not None:
            destination.close()
        if source is not None:
            source.close()


def _sync_file(path: Path) -> None:
    try:
        with path.open("r+b") as database_file:
            os.fsync(database_file.fileno())
    except OSError as exc:
        raise DatabaseAdminError(f"Could not flush database file {path}: {exc}") from exc


def create_backup(database_path: str | Path, destination_path: str | Path) -> Path:
    """Atomically create a new, validated backup without overwriting a file."""
    source = Path(database_path).resolve()
    destination = Path(destination_path).absolute()
    if source == destination.resolve(strict=False):
        raise DatabaseAdminError("Backup destination must differ from the active database")
    if not source.is_file():
        raise DatabaseAdminError(f"Active database file does not exist: {source}")
    if not destination.parent.is_dir():
        raise DatabaseAdminError(f"Backup destination directory does not exist: {destination.parent}")
    if os.path.lexists(destination):
        raise DatabaseAdminError(f"Backup destination already exists; refusing to overwrite it: {destination}")

    temporary = _temporary_path(destination.parent, f".{destination.name}.")
    try:
        _snapshot(source, temporary)
        _validate_database(temporary)
        _sync_file(temporary)
        try:
            # A hard link publishes the completed file atomically and fails if another
            # process created the requested destination after the initial check.
            os.link(temporary, destination)
        except FileExistsError as exc:
            raise DatabaseAdminError(f"Backup destination already exists: {destination}") from exc
        except OSError as exc:
            raise DatabaseAdminError(f"Could not publish backup at {destination}: {exc}") from exc
        return destination
    finally:
        temporary.unlink(missing_ok=True)


def _ensure_no_active_writer(database_path: Path) -> None:
    """Fail if SQLite currently has a writer or cannot checkpoint cleanly."""
    connection = None
    try:
        connection = sqlite3.connect(str(database_path), timeout=0)
        connection.execute("BEGIN IMMEDIATE")
        connection.rollback()
        checkpoint = connection.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
        if checkpoint is not None and checkpoint[0] != 0:
            raise DatabaseAdminError("Database is busy; stop the backend and retry the restore")
    except sqlite3.OperationalError as exc:
        raise DatabaseAdminError(
            "Database is being written or is otherwise busy; stop the backend and retry the restore"
        ) from exc
    except sqlite3.Error as exc:
        raise DatabaseAdminError(f"Could not safely prepare the active database for restore: {exc}") from exc
    finally:
        if connection is not None:
            connection.close()


def restore_database(database_path: str | Path, backup_path: str | Path) -> Path:
    """Validate and atomically restore a backup, retaining a safety snapshot."""
    database = Path(database_path).resolve()
    backup = Path(backup_path).resolve()
    if database == backup:
        raise DatabaseAdminError("Restore source must differ from the active database")
    if not database.is_file():
        raise DatabaseAdminError(f"Active database file does not exist: {database}")
    if not backup.is_file():
        raise DatabaseAdminError(f"Restore backup does not exist: {backup}")

    # Validate before touching the active database or making a safety snapshot.
    _validate_database(backup)
    _validate_database(database)
    _ensure_no_active_writer(database)

    staging = _temporary_path(database.parent, f".{database.name}.restore-")
    safety = database.with_name(
        f"{database.name}.pre-restore-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}-{uuid4().hex[:8]}.sqlite3"
    )
    try:
        _snapshot(backup, staging)
        _validate_database(staging)
        _sync_file(staging)
        safety = create_backup(database, safety)
        try:
            _ensure_no_active_writer(database)
            _restore_snapshot(staging, database)
            _validate_database(database)
        except (DatabaseAdminError, OSError) as restore_error:
            try:
                _restore_snapshot(safety, database)
                _validate_database(database)
            except (DatabaseAdminError, OSError) as rollback_error:
                raise DatabaseAdminError(
                    f"Restore failed and automatic rollback also failed. Preserve the safety backup at {safety}. "
                    f"Restore error: {restore_error}; rollback error: {rollback_error}"
                ) from rollback_error
            raise DatabaseAdminError(
                f"Restore failed; the original database was restored from {safety}: {restore_error}"
            ) from restore_error
        return safety
    finally:
        staging.unlink(missing_ok=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Offline SQLite backup and restore for Network Ping Scanner")
    commands = parser.add_subparsers(dest="command", required=True)
    backup_parser = commands.add_parser("backup", help="create a consistent SQLite backup")
    backup_parser.add_argument("destination", type=Path, help="new destination path; existing files are not overwritten")
    restore_parser = commands.add_parser("restore", help="restore a validated backup while the backend is stopped")
    restore_parser.add_argument("backup", type=Path, help="path to a previously created SQLite backup")
    args = parser.parse_args(argv)
    database = configured_database_path()
    try:
        if args.command == "backup":
            destination = create_backup(database, args.destination)
            print(f"Backup created and validated: {destination}")
        else:
            safety = restore_database(database, args.backup)
            print(f"Restore completed and validated. Previous database preserved at: {safety}")
    except DatabaseAdminError as exc:
        print(f"database-admin: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
