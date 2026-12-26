#!/bin/bash
# Thay toàn bộ dữ liệu đang có bằng bản sao lưu BACKUP. Dừng api trước khi chạy.
set -euo pipefail
shopt -s inherit_errexit
umask 077
export PGOPTIONS="-c client_min_messages=warning"
from="/backups/${BACKUP:?Đặt BACKUP là tên thư mục trong server/backups}"
if [ -f "$from/plasma.dump.gpg" ]; then
  source "$(dirname "$0")/crypt.sh"
  dump() { decrypt "$from/plasma.dump.gpg"; }
  photos() { decrypt "$from/photos.tar.gpg"; }
else
  # Bản tạo trước khi có mã hóa.
  dump() { cat "$from/plasma.dump"; }
  photos() { cat "$from/photos.tar"; }
fi
# Đọc hết cả hai tệp trước khi đụng tới dữ liệu: sai khóa hoặc tệp hỏng thì dừng ở đây.
photos | tar -t > /dev/null
dump | pg_restore -f /tmp/restore.sql
# Vai trò của server không nằm trong bản sao lưu, phải có trước khi cấp lại quyền.
psql -qc "DO \$\$ BEGIN CREATE ROLE plasma_app NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$"
# Xóa cả schema để bảng mới hơn bản sao lưu không chặn việc khôi phục. Cả hai bước nằm trong một giao dịch.
psql -q -v ON_ERROR_STOP=1 --single-transaction -c 'DROP SCHEMA public CASCADE' -c 'CREATE SCHEMA public' -c 'GRANT USAGE ON SCHEMA public TO PUBLIC' -f /tmp/restore.sql > /dev/null
rm /tmp/restore.sql
photos | tar -C /data/photos -x
echo "Đã khôi phục: $BACKUP"
if [ -s /backups/da-xoa.jsonl ]; then
  echo "Có hồ sơ đã xóa theo yêu cầu sau khi tạo bản này. Trước khi chạy lại api: docker compose run --rm setup, rồi docker compose --profile erase run --rm erase --replay"
fi
