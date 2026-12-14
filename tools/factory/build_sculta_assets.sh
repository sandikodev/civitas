#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RECIPES="$ROOT/assets/3d/recipes"
RAW="$ROOT/assets/3d/raw"
PREVIEWS="$ROOT/assets/3d/previews"
OUT_MODELS="$ROOT/apps/web-console/static/models"
MANIFEST="$ROOT/assets/3d/manifest.json"

mkdir -p "$RECIPES" "$RAW" "$PREVIEWS" "$OUT_MODELS"

echo "[assets] Building procedural GLBs via sculta-3d..."
shopt -s nullglob
recipes=("$RECIPES"/*.sculta)
if [ ${#recipes[@]} -eq 0 ]; then
  echo "[assets] No .sculta recipes found in $RECIPES"
  exit 1
fi

entries=()
for recipe in "${recipes[@]}"; do
  name="$(basename "$recipe" .sculta)"
  raw_glb="$RAW/${name}.glb"
  blend_out="$RAW/${name}.blend"
  png_out="$PREVIEWS/${name}.png"
  dist_glb="$OUT_MODELS/${name}.glb"

  echo "[sculta] eval + critique + quad-render: $name"
  npx --yes sculta-3d eval --scene --strict --critique \
    --out "$raw_glb" --render "$png_out" --view iso --size 512 \
    "$recipe"

  echo "[sculta] export .blend archive: $name"
  if command -v blender >/dev/null 2>&1 || [ -n "${BLENDER_BIN:-}" ]; then
    npx --yes sculta-3d eval --scene --strict --out "$blend_out" "$recipe" >/dev/null || echo "[warn] blend export failed for $name (continuing)"
  else
    echo "[warn] Blender not found; skipping .blend archive for $name"
  fi

  echo "[gltf-transform] optimize -> static/models/${name}.glb"
  npx --yes --prefix "$ROOT/apps/web-console" gltf-transform optimize "$raw_glb" "$dist_glb" \
    --compress false --texture-compress webp 2>/dev/null || cp -f "$raw_glb" "$dist_glb"

  size_bytes="$(stat -c %s "$dist_glb")"
  sha="$(sha256sum "$dist_glb" | awk '{print $1}')"
  entries+=("  \"${name}\": { \"file\": \"/models/${name}.glb\", \"bytes\": ${size_bytes}, \"sha256\": \"${sha}\" }")
done

{
  echo "{"
  echo "  \"generator\": \"sculta-3d@0.4.6\","
  echo "  \"generatedAt\": \"$(date -Iseconds)\","
  echo "  \"models\": {"
  IFS=$'\n'
  for i in "${!entries[@]}"; do
    comma=","
    if [ "$i" -eq $((${#entries[@]} - 1)) ]; then
      comma=""
    fi
    echo "${entries[$i]}${comma}"
  done
  echo "  }"
  echo "}"
} > "$MANIFEST"

echo "[assets] Manifest updated at $MANIFEST (${#entries[@]} models)."
