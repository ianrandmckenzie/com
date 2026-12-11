#!/bin/sh

set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
MAX_IMAGE_BYTES=102400
SOURCE_LIST=$(mktemp)
trap 'rm -f "$SOURCE_LIST"' EXIT HUP INT TERM

command_exists() { command -v "$1" >/dev/null 2>&1; }

preserve_original() {
  source=$1
  relative=${source#"$CATEGORY_DIR"/}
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
  max_dimension=1800
  while [ "$max_dimension" -ge 600 ]; do
    quality=82
    while [ "$quality" -ge 25 ]; do
      if command_exists magick; then
        magick "$source" -auto-orient -resize "${max_dimension}x${max_dimension}>" -strip -quality "$quality" "$temporary"
      elif command_exists cwebp; then
        cwebp -quiet -mt -resize "$max_dimension" "$max_dimension" -q "$quality" "$source" -o "$temporary"
      else
        printf '%s\n' "Image conversion requires ImageMagick (magick) or WebP tools (cwebp)." >&2
        exit 1
      fi
      if [ "$(wc -c < "$temporary")" -le "$MAX_IMAGE_BYTES" ]; then
        mv "$temporary" "$output"
        return
      fi
      rm -f "$temporary"
      quality=$((quality - 7))
    done
    max_dimension=$((max_dimension - 300))
  done
  printf '%s\n' "Could not convert $source to WebP under ${MAX_IMAGE_BYTES} bytes." >&2
  exit 1
}

convert_video() {
  source=$1
  output=$2
  temporary="$output.tmp.webm"
  if ! command_exists ffmpeg; then
    printf '%s\n' "Video conversion requires ffmpeg." >&2
    exit 1
  fi
  ffmpeg -y -loglevel error -i "$source" -c:v libvpx-vp9 -b:v 80k -maxrate 80k -bufsize 160k -c:a libopus -b:a 16k "$temporary"
  mv "$temporary" "$output"
}

process_category() {
  category=$1
  MAX_IMAGE_BYTES=$2
  CATEGORY_DIR="$ROOT_DIR/public/$category"
  PRESERVE_DIR="$ROOT_DIR/img_preserve/$category"
  mkdir -p "$CATEGORY_DIR" "$PRESERVE_DIR"
  find "$CATEGORY_DIR" -type f ! -path "$CATEGORY_DIR/manifest.json" ! -path "$CATEGORY_DIR/.gitkeep" -print > "$SOURCE_LIST"

  while IFS= read -r source; do
    case "$source" in
      *.webp)
        if [ "$(wc -c < "$source")" -gt "$MAX_IMAGE_BYTES" ]; then
          optimized="$source.optimized"
          convert_image "$source" "$optimized"
          preserve_original "$source"
          mv "$optimized" "$source"
        fi
        ;;
      *.gif|*.GIF)
        [ "$category" = "3d" ] || { convert_image "$source" "${source%.*}.webp"; preserve_original "$source"; }
        ;;
      *.jpg|*.JPG|*.jpeg|*.JPEG|*.png|*.PNG|*.tif|*.TIF|*.tiff|*.TIFF|*.bmp|*.BMP|*.avif|*.AVIF)
        output="${source%.*}.webp"
        convert_image "$source" "$output"
        preserve_original "$source"
        ;;
      *.webm) : ;;
      *.mp4|*.MP4|*.mov|*.MOV|*.m4v|*.M4V|*.mkv|*.MKV|*.avi|*.AVI)
        convert_video "$source" "${source%.*}.webm"
        preserve_original "$source"
        ;;
    esac
  done < "$SOURCE_LIST"
}

process_category illustrations 102400
process_category 2d 102400
process_category 3d 307200

ROOT_DIR="$ROOT_DIR" node --input-type=module <<'NODE'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { imageSize } from 'image-size';

const root = join(process.env.ROOT_DIR, 'public');
for (const category of ['illustrations', '2d', '3d']) {
  const directory = join(root, category);
  const items = [];
  const assets = new Map();
  const manifestPath = join(directory, 'manifest.json');
  const previous = new Map(
    existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8')).map(item => [item.path, item])
      : [],
  );
  const walk = current => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const absolute = join(current, entry.name);
      if (entry.isDirectory()) walk(absolute);
      else if (/\.(webp|webm|gif)$/i.test(entry.name)) {
        const path = `/${relative(directory, absolute).split('\\').join('/')}`;
        const alt = entry.name.replace(/\.(webp|webm|gif)$/i, '').replace(/[-_]+/g, ' ');
        const extension = entry.name.toLowerCase().match(/\.(webp|webm|gif)$/)[1];
        const key = entry.name.replace(/\.(webp|webm|gif)$/i, '').toLowerCase();
        const asset = assets.get(key) ?? { alt, type: extension === 'webm' ? 'video' : 'image' };
        asset[extension] = `/${category}${path}`;
        assets.set(key, asset);
      }
    }
  };
  if (existsSync(directory)) walk(directory);
  for (const asset of assets.values()) {
    if (asset.webp || asset.gif || asset.webm) {
      asset.path = asset.webp ?? asset.gif ?? asset.webm;
      delete asset.webp;
      delete asset.webm;
      const previousItem = previous.get(asset.path);
      if (previousItem?.alt) asset.alt = previousItem.alt;
      if (asset.type === 'image') {
        const dimensions = imageSize(readFileSync(join(root, asset.path)));
        if (!dimensions.width || !dimensions.height) {
          throw new Error(`Could not determine image dimensions: ${asset.path}`);
        }
        asset.width = dimensions.width;
        asset.height = dimensions.height;
      }
      items.push(asset);
    }
  }
  items.sort((a, b) => a.path.localeCompare(b.path));
  writeFileSync(join(directory, 'manifest.json'), `${JSON.stringify(items, null, 2)}\n`);
}
NODE
