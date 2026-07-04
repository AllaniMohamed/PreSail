from flask import session, g
import sqlite3
import os

try:
    import libsql
except ImportError:
    libsql = None

# ------------------------------
# Database helpers
# ------------------------------

def _using_turso():
    return bool(os.getenv('TURSO_DATABASE_URL')) and libsql is not None


def _create_connection():
    """Create a brand-new connection (used once per request)."""
    if _using_turso():
        url = os.getenv('TURSO_DATABASE_URL')
        token = os.getenv('TURSO_AUTH_TOKEN')
        conn = libsql.connect(url, auth_token=token)
    else:
        db_path = os.path.abspath(os.getenv('SQLITE_DB_FILE', ''))
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
    return conn


def get_db_connection():
    """
    Return a connection for the current request context.

    Reuses one connection per request via flask.g instead of opening a new
    network connection to Turso on every single query. Falls back to a
    plain connection if used outside an app/request context.
    """
    try:
        if 'db_conn' not in g:
            g.db_conn = _create_connection()
        return g.db_conn
    except RuntimeError:
        # No application/request context (e.g. a script or shell) — just
        # hand back a fresh connection, caller is responsible for closing it.
        return _create_connection()


def close_db_connection(exception=None):
    """Call this from an app.teardown_appcontext handler in index.py."""
    conn = g.pop('db_conn', None)
    if conn is not None:
        conn.close()


def _row_to_dict(cur, row):
    """
    Normalize a fetched row to a dict, regardless of backend.

    sqlite3.Row already supports `row['col']`, but libsql cursors return
    plain tuples even after `row_factory` is set — that assignment is a
    silent no-op there. cur.description works identically on both drivers,
    so we always build the dict from it rather than relying on row_factory.
    """
    if row is None:
        return None
    if isinstance(row, sqlite3.Row):
        return dict(row)
    columns = [d[0] for d in cur.description]
    return dict(zip(columns, row))


def is_authenticated():
    """Check if a user is logged in (session has a key)."""
    return 'user_key' in session


def get_remaining_tries(key):
    """Return the current tries count for this key, or None if not found."""
    conn = get_db_connection()
    cur = conn.execute('SELECT tries FROM access_keys WHERE api_key = ?', (key,))
    row = _row_to_dict(cur, cur.fetchone())
    if row is None:
        return None
    # Some keys might have NULL tries (unlimited) – treat as >0
    return row['tries']  # None means unlimited


def get_email(key):
    """Return the email address for this key, or None if not found."""
    conn = get_db_connection()
    cur = conn.execute('SELECT user_email FROM access_keys WHERE api_key = ?', (key,))
    row = _row_to_dict(cur, cur.fetchone())
    if row is None:
        return None
    return row['user_email']


def update_email(key, new_email):
    """Update the email address for this key, or None if not found."""
    conn = get_db_connection()
    conn.execute('UPDATE access_keys SET user_email = ? WHERE api_key = ?', (new_email, key,))
    conn.commit()


def decrement_tries(key):
    """Decrement tries by 1 for the given key (if not NULL)."""
    conn = get_db_connection()
    conn.execute('UPDATE access_keys SET tries = tries - 1 WHERE api_key = ? AND tries IS NOT NULL', (key,))
    conn.commit()
