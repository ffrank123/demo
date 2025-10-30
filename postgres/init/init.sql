-- Create application database and user
CREATE USER appuser WITH PASSWORD 'apppassword';
CREATE DATABASE appdb OWNER appuser;
GRANT ALL PRIVILEGES ON DATABASE appdb TO appuser;

-- Create n8n database and user
CREATE USER n8nuser WITH PASSWORD 'n8npassword';
CREATE DATABASE n8ndb OWNER n8nuser;
GRANT ALL PRIVILEGES ON DATABASE n8ndb TO n8nuser;


