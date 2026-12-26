#!/bin/bash
# Sao lưu mã hóa. Chạy trong container (docker-compose.yml): backup.sh | backup.sh schedule
# Mỗi bản: plasma.dump.gpg và photos.tar.gpg, mã hóa AES-256 bằng BACKUP_KEY. Sao lưu xong thì thử khôi phục và đối chiếu ảnh.
set -euo pipefail
shopt -s inherit_errexit
umask 077
export PGOPTIONS="-c client_min_messages=warning"
source "$(dirname "$0")/crypt.sh"

record() { # tên, true|false, ghi chú
  psql -q -v name="$1" -v ok="$2" -v detail="$3" <<< "INSERT INTO backup_run (name, ok, detail) VALUES (:'name', :'ok', :'detail');"
}

# Khôi phục vào cơ sở dữ liệu tạm rồi so mã SHA-256 của từng ảnh trong bản sao lưu với mã đã ghi. In số ảnh khớp.
verify() {
  local from=$1 db=plasma_thu_khoi_phuc work
  work=$(mktemp -d)
  dropdb --if-exists --force "$db"
  createdb "$db"
  decrypt "$from/plasma.dump.gpg" | pg_restore --no-owner --no-privileges --exit-on-error -d "$db"
  # Ảnh của dữ liệu mô phỏng (demo/) chỉ có thông tin, không có tệp.
  psql -d "$db" -Atc "SELECT encode(sha256, 'hex') || '  ./' || storage_key FROM wound_image WHERE storage_key NOT LIKE 'demo/%'" | LC_ALL=C sort > "$work/expected"
  decrypt "$from/photos.tar.gpg" | tar -x --to-command='echo "$(sha256sum | cut -d" " -f1)  $TAR_FILENAME"' | LC_ALL=C sort > "$work/found"
  dropdb --force "$db"
  LC_ALL=C comm -23 "$work/expected" "$work/found" > "$work/wrong"
  if [ -s "$work/wrong" ]; then
    echo "$(wc -l < "$work/wrong") ảnh thiếu tệp hoặc sai mã, ví dụ $(head -1 "$work/wrong" | cut -d' ' -f3)" >&2
    rm -r "$work"
    return 1
  fi
  wc -l < "$work/expected"
  rm -r "$work"
}

backup() {
  local name=$1 images
  # Cơ sở dữ liệu trước rồi tới ảnh: ảnh chỉ thêm, nên mọi dòng trong bản sao lưu đều có tệp. Ảnh thu nhỏ tạo lại được nên bỏ qua.
  mkdir "/backups/$name.tmp"
  pg_dump -Fc | encrypt > "/backups/$name.tmp/plasma.dump.gpg"
  tar -C /data/photos --exclude=./thumbs -c . | encrypt > "/backups/$name.tmp/photos.tar.gpg"
  images=$(verify "/backups/$name.tmp")
  mv "/backups/$name.tmp" "/backups/$name"
  echo "đã thử khôi phục, $images ảnh khớp mã"
}

once() {
  local name log
  name=$(date +%Y%m%d-%H%M%S)
  log=$(mktemp)
  # Bản cũ tạo trước khi có mã hóa: ít nhất người dùng khác trên máy không đọc được.
  find /backups -mindepth 1 -maxdepth 1 -type d -name '20*' -exec chmod -R go= {} +
  # Tiến trình riêng để set -e còn hiệu lực bên trong.
  if bash "$0" run "$name" > "$log" 2>&1; then
    record "$name" true "$(tail -1 "$log")"
    echo "Đã sao lưu: $name ($(tail -1 "$log"))"
    # Chỉ dọn bản cũ sau khi có bản mới dùng được.
    find /backups -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/20[0-9]{6}-[0-9]{6}(\.tmp)?' -mtime "+${BACKUP_KEEP_DAYS:-14}" -exec rm -r {} +
  else
    cat "$log" >&2
    # Bản hỏng không dùng được, giữ lại thì lỗi nhiều ngày liền làm đầy ổ.
    rm -rf "/backups/$name.tmp"
    echo "Sao lưu $name LỖI" >&2
    record "$name" false "$(tail -c 300 "$log" | tr '\n' ' ')" || true
    return 1
  fi
}

case "${1:-once}" in
  run) backup "$2" ;;
  once) once ;;
  schedule)
    while true; do
      next=$(date -d "${BACKUP_AT:-02:00}" +%s)
      now=$(date +%s)
      [ "$next" -gt "$now" ] || next=$(date -d "tomorrow ${BACKUP_AT:-02:00}" +%s)
      echo "Lần sao lưu tới: $(date -d "@$next" '+%d/%m/%Y %H:%M')"
      sleep $((next - now))
      once || true
    done ;;
esac
