#!/bin/sh
set -eu

variant="${SVARA_ASR_MODEL:-base}"
threads="${SVARA_ASR_THREADS:-2}"

case "$variant" in
    base)
        filename="ggml-base.bin"
        # Published by whisper.cpp in models/README.md at v1.7.6.
        checksum="465707469ff3a37a2b9b8d8f89f2f99de7299dac"
        ;;
    small)
        filename="ggml-small.bin"
        # Published by whisper.cpp in models/README.md at v1.7.6.
        checksum="55356645c2b361a969dfd0ef2c5a50d530afd8d5"
        ;;
    *)
        printf 'Unsupported SVARA_ASR_MODEL: %s (expected base or small)\n' "$variant" >&2
        exit 1
        ;;
esac

model="/models/$filename"
temporary="$model.download"
verified() {
    printf '%s  %s\n' "$checksum" "$1" | sha1sum --check --status
}

if ! verified "$model" 2>/dev/null; then
    trap 'rm -f "$temporary"' EXIT
    curl --silent --show-error --fail --location --proto '=https' --proto-redir '=https' --connect-timeout 15 \
        --max-time 600 --retry 1 --output "$temporary" \
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${filename}?download=true"
    verified "$temporary" || { printf '%s\n' "Whisper model checksum mismatch for $filename" >&2; exit 1; }
    mv "$temporary" "$model"
    trap - EXIT
fi

exec whisper-server -m "$model" -l hi -t "$threads" --host 0.0.0.0 --port 8081 --no-timestamps
