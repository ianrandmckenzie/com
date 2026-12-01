#!/bin/sh

set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
ILLUSTRATIONS_DIR="$ROOT_DIR/public/illustrations"
PRESERVE_DIR="$ROOT_DIR/img_preserve/illustrations"
MAX_IMAGE_BYTES=102400

mkdir -p "$ILLUSTRATIONS_DIR" "$PRESERVE_DIR"

command_exists() { command -v "$1" >/dev/null 2>&1; }

preserve_original() {
  source=$1
  relative=${source#"$ILLUSTRATIONS_DIR"/}
  destination="$PRESERVE_DIR/$relative"
  mkdir -p "$(dirname "$destination")"
  if [ -e "$destination" ]; then
    printf '%s\n' "Cannot preserve $source: $destination already exists." >&2
    exit 1
  fi
  mv "$source" "$destination"
}

convert_image() {
  source=$1
  output=$2
  temporary="$output.tmp.webp"

  if command_exists magick; then
    max_dimension=1800
    while [ "$max_dimension" -ge 600 ]; do
      quality=82
      while [ "$quality" -ge 25 ]; do
        magick "$source" -auto-orient -resize "${max_dimension}x${max_dimension}>" -strip -quality "$quality" "$temporary"
        if [ "$(wc -c < "$temporary")" -le "$MAX_IMAGE_BYTES" ]; then
          mv "$temporary" "$output"
          return
        fi
        rm -f "$temporary"
        quality=$((quality - 7))
      done
      max_dimension=$((max_dimension - 300))
    done
  elif command_exists cwebp; then
    max_dimension=1800
    while [ "$max_dimension" -ge 600 ]; do
      quality=82
      while [ "$quality" -ge 25 ]; do
        cwebp -quiet -mt -resize "$max_dimension" "$max_dimension" -q "$quality" "$source" -o "$temporary"
        if [ "$(wc -c < "$temporary")" -le "$MAX_IMAGE_BYTES" ]; then
          mv "$temporary" "$output"
          return
        fi
        rm -f "$temporary"
        quality=$((quality - 7))
      done
      max_dimension=$((max_dimension - 300))
    done
  else
    printf '%s\n' "Image conversion requires ImageMagick (magick) or WebP tools (cwebp)." >&2
    exit 1
  fi

  printf '%s\n' "Could not convert $source to WebP under 100KB." >&2
  exit 1
}

convert_video() {
  source=$1
  output=$2
  temporary="$output.tmp"
  if ! command_exists ffmpeg; then
    printf '%s\n' "Video conversion requires ffmpeg." >&2
    exit 1
  fi
  ffmpeg -y -loglevel error -i "$source" -c:v libvpx-vp9 -b:v 80k -maxrate 80k -bufsize 160k -c:a libopus -b:a 16k "$temporary"
  mv "$temporary" "$output"
}

SOURCE_LIST=$(mktemp)
trap 'rm -f "$SOURCE_LIST"' EXIT HUP INT TERM
find "$ILLUSTRATIONS_DIR" -type f ! -path "$ILLUSTRATIONS_DIR/manifest.json" ! -path "$ILLUSTRATIONS_DIR/.gitkeep" -print > "$SOURCE_LIST"

while IFS= read -r source; do
  case "$source" in
    *.webp)
      if [ "$(wc -c < "$source")" -gt "$MAX_IMAGE_BYTES" ]; then
        optimized="$source.optimized"
        convert_image "$source" "$optimized"
        preserve_original "$source"
        mv "$optimized" "$source"
        printf '%s\n' "Optimized $(basename "$source")"
      fi
      ;;
    *.jpg|*.JPG|*.jpeg|*.JPEG|*.png|*.PNG|*.gif|*.GIF|*.tif|*.TIF|*.tiff|*.TIFF|*.bmp|*.BMP|*.avif|*.AVIF)
      output="${source%.*}.webp"
      convert_image "$source" "$output"
      preserve_original "$source"
      printf '%s\n' "Converted $(basename "$source")"
      ;;
    *.webm) : ;;
    *.mp4|*.MP4|*.mov|*.MOV|*.m4v|*.M4V|*.mkv|*.MKV|*.avi|*.AVI)
      output="${source%.*}.webm"
      convert_video "$source" "$output"
      preserve_original "$source"
      printf '%s\n' "Converted $(basename "$source")"
      ;;
  esac
done < "$SOURCE_LIST"

ROOT_DIR="$ROOT_DIR" node --input-type=module <<'NODE'
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(process.env.ROOT_DIR, 'public', 'illustrations');
const items = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else if (/\.(webp|webm)$/i.test(entry.name)) {
      const path = `/${relative(root, absolute).split('\\').join('/')}`;
      const name = entry.name.replace(/\.(webp|webm)$/i, '').replace(/[-_]+/g, ' ');
      items.push({ path: `/illustrations${path}`, type: entry.name.toLowerCase().endsWith('.webm') ? 'video' : 'image', alt: name });
    }
  }
}

if (existsSync(root)) walk(root);
items.sort((a, b) => a.path.localeCompare(b.path));
writeFileSync(join(root, 'manifest.json'), `${JSON.stringify(items, null, 2)}\n`);
NODE
