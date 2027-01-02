# Deploying Snapkas

One container plus Postgres, behind a reverse proxy that ends HTTPS. HTTPS is
required: the session cookie is `Secure`, so over plain HTTP you can sign in on
`localhost` only.

## Settings

| Name | Needed | What it does |
|---|---|---|
| `DB_PASSWORD` | yes | Password of the database. Postgres remembers the first one, so never change it here alone. |
| `ALLOWED_EMAILS` | yes | The emails that may sign up, separated by commas. Nobody else can. |
| `ANTHROPIC_API_KEY` | yes | Reads the photos and writes the report summary. Set a monthly limit in the Claude Console. |
| `EXTRACTOR` | no | `api` (default here). `fake` answers by the name of the file, to try the app without a key. |
| `APP_PORT` | no | The port on the server itself. Default 8097. |
| `TZ` | no | Default `Asia/Jakarta`. Decides "today" for a receipt without a date. |

On a laptop the photos are read through the Claude Code CLI and its
subscription. A server has no signed-in CLI, so it uses an API key.

## First time

1. Get the code on the server.
2. Make a settings file **outside** the code folder, readable only by you
   (`chmod 600`), with the names above. For the password: `openssl rand -hex 24`.
3. Build and start. Database changes apply themselves at every start.

   ```sh
   docker compose -f docker-compose.prod.yml --env-file ../stack.env up -d --build --wait
   ```

4. Point the reverse proxy at `127.0.0.1:<APP_PORT>`. In nginx, outside `server`:

   ```
   limit_req_zone $binary_remote_addr zone=snapkas_auth:1m rate=2r/m;
   ```

   and inside it:

   ```
   client_max_body_size 6m;
   client_body_buffer_size 6m;
   proxy_set_header Host $host;
   proxy_read_timeout 90s;

   location / {
       proxy_pass http://127.0.0.1:8097;
   }
   location /api/auth/ {
       limit_req zone=snapkas_auth burst=10 nodelay;
       limit_req_status 429;
       proxy_pass http://127.0.0.1:8097;
   }
   ```

   - `limit_req` stops one visitor from guessing passwords or keeping the server
     busy. Behind a CDN, nginx must first learn the visitor's real address
     (`set_real_ip_from`, `real_ip_header`), or everybody shares one limit.
   - `client_body_buffer_size` keeps photos in memory, off the disk.
   - `Host` lets the app tell its own pages from a stranger's.
5. Open the site and make your account at once: whoever signs up first with an
   allowed email gets it. Add somebody else's email only when they are ready to
   sign up right away.

## Later

- **New version:** pull the code, make a dump (below), run step 3 again. The old
  version keeps running during the build.
- **Going back:** check out the older version and run step 3 again. It does not
  undo database changes, so restore the dump first when there were any.
- **Forgotten password:** prints a new one and signs out every device. Log in
  with it, then choose your own in Settings.

  ```sh
  docker exec snapkas-prod-app-1 /snapkas -reset-password you@example.com
  ```

  Still "too many attempts"? `docker restart snapkas-prod-app-1` clears the count.

- **Backup:** everything is in Postgres. Photos are never stored. The file
  holds your whole money history: keep it outside the code folder. Each one gets
  a name of its own, so a new copy never replaces a good one.

  ```sh
  (umask 077; docker exec snapkas-prod-db-1 pg_dump -U snapkas -Fc snapkas > ~/snapkas-$(date +%F_%H%M).dump)
  ```

- **Restore:** this replaces everything with what is in the dump you name.

  ```sh
  docker stop snapkas-prod-app-1
  docker exec snapkas-prod-db-1 dropdb -U snapkas --force snapkas
  docker exec snapkas-prod-db-1 createdb -U snapkas snapkas
  docker exec -i snapkas-prod-db-1 pg_restore -U snapkas -d snapkas --no-owner --exit-on-error < ~/snapkas-2027-01-02_0900.dump
  docker start snapkas-prod-app-1
  ```

Never run `down -v`: it deletes the data.
