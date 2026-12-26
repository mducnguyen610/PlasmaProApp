# Mã hóa và giải mã bản sao lưu bằng BACKUP_KEY. Khóa đi qua ống riêng nên không hiện trong danh sách tiến trình.
: "${BACKUP_KEY:?Thiếu BACKUP_KEY. Chạy lại db/make-env.mjs theo README.md}"
export GNUPGHOME=/tmp/gnupg
mkdir -p -m 700 "$GNUPGHOME"
gpg_with_key() { gpg --batch --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<< "$BACKUP_KEY"; }
encrypt() { gpg_with_key --symmetric --cipher-algo AES256 --compress-algo none; }
decrypt() { gpg_with_key --decrypt "$1"; }
