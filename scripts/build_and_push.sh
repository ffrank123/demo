#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "Usage: $0 <dockerhub-username> <image-prefix> [tag]"
  exit 1
fi

USER="$1"
PREFIX="$2"
TAG="${3:-latest}"

echo "Building images..."
docker build -t "$USER/$PREFIX-chat:$TAG" ./chat
docker build -t "$USER/$PREFIX-dashboard:$TAG" ./dashboard
docker build -t "$USER/$PREFIX-nginx:$TAG" ./nginx

echo "Pushing images..."
docker push "$USER/$PREFIX-chat:$TAG"
docker push "$USER/$PREFIX-dashboard:$TAG"
docker push "$USER/$PREFIX-nginx:$TAG"

echo "Done."


