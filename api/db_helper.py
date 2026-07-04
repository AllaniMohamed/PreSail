from flask import session
import sqlite3
import os

# ------------------------------
# Database helpers
# ------------------------------
def get_db_connection():
    db_path = os.path.abspath(os.getenv('SQLITE_DB_FILE', ''))
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn

def is_authenticated():
    """Check if a user is logged in (session has a key)."""
    return 'user_key' in session

def get_remaining_tries(key):
    """Return the current tries count for this key, or None if not found."""
    conn = get_db_connection()
    cur = conn.execute('SELECT tries FROM access_keys WHERE api_key = ?', (key,))
    row = cur.fetchone()
    conn.close()
    if row is None:
        return None
    # Some keys might have NULL tries (unlimited) – treat as >0
    if row['tries'] is None:
        return None   # Means unlimited
    return row['tries']

def get_email(key):
    """Return the email address for this key, or None if not found."""
    conn = get_db_connection()
    cur = conn.execute('SELECT user_email FROM access_keys WHERE api_key = ?', (key,))
    row = cur.fetchone()
    conn.close()
    if row['user_email'] is None:
        return None
    return row['user_email']

def update_email(key, new_email):
    """Update the email address for this key, or None if not found."""
    conn = get_db_connection()
    conn.execute('UPDATE access_keys SET user_email = ? WHERE api_key = ?', (new_email, key,))
    conn.commit()
    conn.close()

def decrement_tries(key):
    """Decrement tries by 1 for the given key (if not NULL)."""
    conn = get_db_connection()
    conn.execute('UPDATE access_keys SET tries = tries - 1 WHERE api_key = ? AND tries IS NOT NULL', (key,))
    conn.commit()
    conn.close()