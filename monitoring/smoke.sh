#!/bin/sh
# Uruchamiany raz po starcie compose (usługa "smoke"). Nie zapisuje niczego w bazie.
set -eu

API=http://api:8000
LOKI=http://loki:3100
MARKER="smoke=$(date +%s)"

# Loki nie ma powłoki w obrazie, więc na jego gotowość czekamy stąd
# 503 przez pierwsze kilkanaście sekund to normalne, więc bez wypisywania błędów
curl -fs -o /dev/null --retry 60 --retry-delay 2 --retry-all-errors "$LOKI/ready" || {
  echo "BŁĄD: Loki nie jest gotowe" >&2
  exit 1
}
echo "OK: Loki gotowe"

curl -fsS "$API/ready?$MARKER"
echo
echo "OK: API gotowe"

# Alloy wykrywa kontenery co ok. 60 s, stąd zapas czasu
i=0
while [ "$i" -lt 60 ]; do
  logs=$(curl -fsS -G "$LOKI/loki/api/v1/query_range" \
    --data-urlencode "query={service=\"api\"} |= \"$MARKER\"")
  case "$logs" in
    *'"values"'*)
      echo "OK: wpis $MARKER jest w logach"
      exit 0
      ;;
  esac
  i=$((i + 1))
  sleep 2
done

echo "BŁĄD: wpis $MARKER nie dotarł do Loki w ciągu 120 s" >&2
exit 1
