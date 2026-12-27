cat > /Users/user/update-appmobile.sh <<'EOF'
#!/bin/bash

set -e

PROJECT="/Users/user/appmobile"

echo "===== 1. UPDATE GITHUB ====="
cd "$PROJECT"

git fetch origin
git reset --hard origin/main

echo "===== 2. BUILD SHARED + WEB ====="
npm run build:shared
npm run build:web

echo "===== 3. RESTART SERVER 8081 ====="
OLD_PID=$(lsof -tiTCP:8081 -sTCP:LISTEN || true)

if [ -n "$OLD_PID" ]; then
  kill $OLD_PID
  sleep 2
fi

cd "$PROJECT/apps/mobile"

nohup npx serve dist -l 8081 -s > /tmp/appmobile-serve.log 2>&1 &

sleep 3

echo "===== 4. CHECK WEBSITE ====="
curl -f http://localhost:8081/ > /dev/null

echo "===== COMPLETE ====="
cd "$PROJECT"
git log -1 --oneline

echo "Website: http://localhost:8081"
EOF

chmod +x /Users/user/update-appmobile.sh