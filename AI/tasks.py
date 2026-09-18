"""Compatibility entry point for the legacy worker command."""

from tasks.album_tasks import process_album

__all__ = ["process_album"]
