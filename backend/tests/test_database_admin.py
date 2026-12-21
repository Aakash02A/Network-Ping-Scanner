import sqlite3

import pytest

from app import database_admin
from app.repositories.alert_repository import AlertRepository
from app.repositories.inventory_repository import InventoryRepository
from app.repositories.monitoring_repository import MonitoringRepository
from app.repositories.scan_repository import ScanRepository


def make_database(path, record):
    scan_repository = ScanRepository(path)
    scan_repository.initialize()
    InventoryRepository(path).initialize()
    MonitoringRepository(path).initialize()
    AlertRepository(path).initialize()
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE backup_test_records(value TEXT PRIMARY KEY)")
        db.execute("INSERT INTO backup_test_records(value) VALUES(?)", (record,))


def records(path):
    with sqlite3.connect(path) as db:
        return [row[0] for row in db.execute("SELECT value FROM backup_test_records ORDER BY value")]


def test_backup_is_consistent_and_does_not_overwrite_destination(tmp_path):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "chosen-backup.sqlite3"
    make_database(database, "record-in-wal")
    writer = sqlite3.connect(database)
    writer.execute("PRAGMA journal_mode=WAL")
    writer.execute("INSERT INTO backup_test_records(value) VALUES('committed-in-wal')")
    writer.commit()
    assert (tmp_path / "active.sqlite3-wal").is_file()

    try:
        assert database_admin.create_backup(database, backup) == backup
        database_admin._validate_database(backup)
        assert records(backup) == ["committed-in-wal", "record-in-wal"]
    finally:
        writer.close()

    with pytest.raises(database_admin.DatabaseAdminError, match="already exists"):
        database_admin.create_backup(database, backup)
    assert records(backup) == ["committed-in-wal", "record-in-wal"]


def test_restore_replaces_data_and_preserves_pre_restore_snapshot(tmp_path):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "known-good.sqlite3"
    make_database(database, "original")
    database_admin.create_backup(database, backup)
    db = sqlite3.connect(database)
    try:
        db.execute("INSERT INTO backup_test_records(value) VALUES('later-change')")
        db.commit()
    finally:
        db.close()

    safety = database_admin.restore_database(database, backup)

    assert safety.is_file()
    database_admin._validate_database(database)
    database_admin._validate_database(safety)
    assert records(database) == ["original"]
    assert records(safety) == ["later-change", "original"]
    # Reopening models persistence after a backend process/container restart.
    assert records(database) == ["original"]


@pytest.mark.parametrize("content", [b"not a sqlite database", b"SQLite format 3\x00" + b"x" * 80])
def test_invalid_or_corrupt_backup_is_rejected_without_changing_active_data(tmp_path, content):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "invalid.sqlite3"
    make_database(database, "keep-me")
    backup.write_bytes(content)

    with pytest.raises(database_admin.DatabaseAdminError):
        database_admin.restore_database(database, backup)

    assert records(database) == ["keep-me"]
    assert not list(tmp_path.glob("active.sqlite3.pre-restore-*.sqlite3"))


def test_unrelated_valid_sqlite_database_is_not_accepted_as_backup(tmp_path):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "unrelated.sqlite3"
    make_database(database, "keep-me")
    with sqlite3.connect(backup) as db:
        db.execute("CREATE TABLE unrelated(value TEXT)")

    with pytest.raises(database_admin.DatabaseAdminError, match="not a recognized"):
        database_admin.restore_database(database, backup)

    assert records(database) == ["keep-me"]


def test_restore_refuses_active_sqlite_writer_and_preserves_data(tmp_path):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "backup.sqlite3"
    make_database(database, "keep-me")
    database_admin.create_backup(database, backup)
    writer = sqlite3.connect(database, timeout=0)
    writer.execute("BEGIN IMMEDIATE")

    try:
        with pytest.raises(database_admin.DatabaseAdminError, match="being written|busy"):
            database_admin.restore_database(database, backup)
        writer.rollback()
        assert records(database) == ["keep-me"]
    finally:
        writer.close()


def test_restore_failure_keeps_current_database_and_preserves_safety_copy(tmp_path, monkeypatch):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "backup.sqlite3"
    make_database(database, "current")
    database_admin.create_backup(database, backup)
    db = sqlite3.connect(backup)
    try:
        db.execute("INSERT INTO backup_test_records(value) VALUES('restored')")
        db.commit()
    finally:
        db.close()

    restore_snapshot = database_admin._restore_snapshot
    calls = 0

    def fail_after_mutating_database(source, destination):
        nonlocal calls
        calls += 1
        if calls == 1:
            restore_snapshot(source, destination)
            raise database_admin.DatabaseAdminError("injected restore failure")
        restore_snapshot(source, destination)

    monkeypatch.setattr(database_admin, "_restore_snapshot", fail_after_mutating_database)
    with pytest.raises(database_admin.DatabaseAdminError, match="original database was restored") as error:
        database_admin.restore_database(database, backup)

    assert records(database) == ["current"]
    safety = next(path for path in tmp_path.glob("active.sqlite3.pre-restore-*.sqlite3") if str(path) in str(error.value))
    assert records(safety) == ["current"]


def test_command_line_backup_and_restore_use_configured_database(tmp_path, monkeypatch, capsys):
    database = tmp_path / "active.sqlite3"
    backup = tmp_path / "cli-backup.sqlite3"
    make_database(database, "cli-original")
    monkeypatch.setattr(database_admin, "configured_database_path", lambda: database)

    assert database_admin.main(["backup", str(backup)]) == 0
    assert "Backup created and validated" in capsys.readouterr().out
    db = sqlite3.connect(database)
    try:
        db.execute("INSERT INTO backup_test_records(value) VALUES('cli-later')")
        db.commit()
    finally:
        db.close()

    assert database_admin.main(["restore", str(backup)]) == 0
    assert "Previous database preserved at" in capsys.readouterr().out
    assert records(database) == ["cli-original"]
