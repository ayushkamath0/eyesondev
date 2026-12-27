"""Manage an isolated, loopback-only cluster. Never use the user's default cluster."""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys

BASE = Path(__file__).resolve().parent / ".local"
DATA = BASE / "cluster"
KEY = BASE / "password"
PORT = 55440


def dsn():
    return f"postgresql://reader:{KEY.read_text().strip()}@127.0.0.1:{PORT}/postgres"


def control(action):
    BASE.mkdir(exist_ok=True)
    default = r"C:\Program Files\PostgreSQL\16\bin" if os.name == "nt" else ""
    folder = Path(os.getenv("PGBIN", default) or Path(shutil.which("initdb")).parent)

    def run(program, *args, check=True):
        return subprocess.run([str(folder / program), "-D", DATA, *args], check=check).returncode

    if action == "start":
        if not DATA.exists():
            if not KEY.exists():
                with KEY.open("x") as out:
                    out.write(secrets.token_hex(28))
                KEY.chmod(0o600)
            run("initdb", "-U", "reader", "-E", "UTF8", "--locale=C", "-A", "scram-sha-256",
                "--pwfile", KEY)
        if run("pg_ctl", "status", check=False):
            # CI runners cannot write to the system PostgreSQL socket directory.
            # All fixtures use loopback TCP, so no Unix socket is needed.
            options = f"-p {PORT} -h 127.0.0.1"
            if os.name != "nt":
                options += " -c unix_socket_directories="
            run("pg_ctl", "start", "-w", "-l", BASE / "postgres.log", "-o", options)
    elif action == "stop":
        run("pg_ctl", "stop", "-m", "fast", "-w")
    else:
        raise ValueError("Use start or stop")


if __name__ == "__main__":
    control(sys.argv[1])
