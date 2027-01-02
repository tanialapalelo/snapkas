set -x
if [ -f .shots/fast ]; then
unset DATABASE_URL PGHOST PGUSER PGPASSWORD
exec 3>out/steps.txt; say() { echo "$*" >&3; }
mkdir -p /tmp/bin; printf '#!/bin/sh\nexit 1\n' > /tmp/bin/claude; chmod +x /tmp/bin/claude; export PATH=/tmp/bin:$PATH
cp .env.example .env; echo 'ALLOWED_EMAILS="me@example.com"' >> .env
start() { setsid make dev > out/dev-$1.txt 2>&1 & pid=$!; curl --retry 90 --retry-connrefused --retry-delay 1 -sf -o /dev/null http://localhost:5173/api/health; say "start $1: $?"; }
halt() { kill -INT -- -$pid; sleep 2; kill -- -$pid; sleep 2; }
post() { curl -s -o out/last.json -w '%{http_code}' -b $1 -c $1 -H 'Content-Type: application/json' -H 'Origin: http://localhost:5173' -d "$3" http://localhost:5173/api$2; }
start 1; say "sign up $(post jar /auth/signup '{"email":"me@example.com","password":"a long enough password"}')"
id=$(curl -s -b jar http://localhost:5173/api/categories | jq -r '.[0].id')
say "save $(post jar /transactions "{\"id\":\"11111111-1111-4111-8111-111111111111\",\"type\":\"expense\",\"amount\":25000,\"merchant\":\"Kopi\",\"date\":\"2027-01-02\",\"categoryId\":\"$id\",\"source\":\"\"}")"
say "no copy yet: $(ls ~/snapkas-backups 2>&1)"
make restore FILE=/etc/hostname; say "restore while running: $?"
halt; start 2; say "copies: $(ls -l ~/snapkas-backups | tail -n +2)"; f=$(ls ~/snapkas-backups/*.dump | head -1)
curl -s -b jar -X DELETE -H 'Origin: http://localhost:5173' http://localhost:5173/api/transactions/11111111-1111-4111-8111-111111111111
halt; make restore FILE=$f > out/restore.txt 2>&1; say "restore: $?"; say "$(cat out/restore.txt | tail -3)"
make password EMAIL=me@example.com > out/password.txt 2>&1; say "password: $?"; pw=$(tail -1 out/password.txt)
start 3; say "old password $(post jar2 /auth/login '{"email":"me@example.com","password":"a long enough password"}') new $(post jar2 /auth/login "{\"email\":\"me@example.com\",\"password\":\"$pw\"}")"
say "entry back: $(curl -s -b jar2 'http://localhost:5173/api/transactions?from=2027-01-01&to=2027-01-31' | jq -c '.transactions|map(.merchant)')"
make demo > out/demo.txt 2>&1 &
curl --retry 60 --retry-connrefused --retry-delay 1 -sf -o /dev/null http://localhost:5174/api/health
say "demo login $(curl -s -o /dev/null -w '%{http_code}' -b jar2 -c jar2 -H 'Content-Type: application/json' -H 'Origin: http://localhost:5174' -d '{"email":"demo@snapkas.local","password":"just a demo"}' http://localhost:5174/api/auth/login); my own still: $(curl -s -b jar2 http://localhost:5173/api/me)"
halt
exit 0
fi
echo "local   all all trust" >/dev/null
export E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/snapkas_e2e?sslmode=disable
if [ ! -f .shots/fast ]; then
createdb snapkas_e2e
(make migrate && make check) > out/check.txt 2>&1; tail -15 out/check.txt
make e2e E2E_RESET=true > out/e2e.txt 2>&1; tail -60 out/e2e.txt
cp -r apps/web/screenshots out/e2e-shots
fi
make demo QUIET=6 DEMO_DATABASE_URL=postgres://postgres:postgres@localhost:5432/snapkas_demo?sslmode=disable DEMO_RESET="createdb snapkas_demo" > out/demo.txt 2>&1 &
curl --retry 60 --retry-connrefused --retry-delay 1 -sf -o /dev/null http://localhost:5174/api/health
cp .shots/*.mjs apps/web/; cp .shots/*.html apps/web/; cd apps/web && OUT=../../out
export OUT
for f in ${SCRIPTS:-$(cat ../../.shots/scripts)}; do timeout 300 node $f; done
