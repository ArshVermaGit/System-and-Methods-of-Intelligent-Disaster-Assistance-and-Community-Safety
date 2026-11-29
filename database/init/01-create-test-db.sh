#!/usr/bin/env bash
set -e

# Create test database and enable PostGIS extension
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE disaster_test_db'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'disaster_test_db')\gexec
    GRANT ALL PRIVILEGES ON DATABASE disaster_test_db TO "$POSTGRES_USER";
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "disaster_test_db" <<-EOSQL
    CREATE EXTENSION IF NOT EXISTS postgis;
EOSQL
