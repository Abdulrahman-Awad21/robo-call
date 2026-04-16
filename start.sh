#!/bin/bash
# Start the full Robocall stack from the project root.
# Usage: ./start.sh

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "[robocall] Starting backend..."
uvicorn backend.app.main:app --host 0.0.0.0 --port 5000 &
BACKEND_PID=$!

echo "[robocall] Starting frontend..."
cd "$ROOT/frontend" && npm run dev &
FRONTEND_PID=$!

echo "[robocall] Backend PID : $BACKEND_PID"
echo "[robocall] Frontend PID: $FRONTEND_PID"
echo "[robocall] Press Ctrl+C to stop everything."

# Shut down both on Ctrl+C
trap "echo '[robocall] Stopping...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" SIGINT SIGTERM

wait
