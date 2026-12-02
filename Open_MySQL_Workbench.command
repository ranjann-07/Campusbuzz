#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Start local MySQL server if not running yet
if ! mysqladmin -h 127.0.0.1 -u root ping >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    brew services start mysql >/dev/null 2>&1 || true
    sleep 2
  fi
fi

# Open CampusBuzz native EER Diagram and SQL Showcase inside MySQL Workbench
open -a /Applications/MySQLWorkbench.app "$PROJECT_DIR/CampusBuzz_ER_Diagram.mwb"
sleep 2
open -a /Applications/MySQLWorkbench.app "$PROJECT_DIR/backend/campusbuzz_mysql_showcase.sql"
