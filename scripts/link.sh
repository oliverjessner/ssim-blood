#!/usr/bin/env bash
set -eu
: "${NODE_INCLUDE:?Set NODE_INCLUDE to the directory containing node_api.h}"
# Usage: bash scripts/link.sh directory-with-ssim.h-and-libssim.a output.node [max-macos-bytes]
args=(-std=c11 -O2 -Wall -Wextra -Werror -fPIC -fvisibility=hidden -I"$NODE_INCLUDE" -I"$1")
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    link_macos_addon() {
      local archive=$1 output=$2
      shift 2
      clang "${args[@]}" "$@" -bundle -undefined dynamic_lookup -Wl,-dead_strip \
        -Wl,-exported_symbol,_napi_register_module_v1 -Wl,-exported_symbol,_node_api_module_get_api_version_v1 \
        node/addon.c "$archive" -o "$output"
      strip -x "$output"
      codesign -f -s - "$output"
    }
    link_macos_addon "$1/libssim.a" "$2"
    # Older linkers can spill __TEXT onto another 16 KiB page. Reduce
    # the C shim and omit the lazy-binding helper via chained fixups.
    if [ -n "${3:-}" ] && [ "$(wc -c < "$2")" -gt "$3" ]; then
      link_macos_addon "$1/libssim.a" "$2" -Oz -Wl,-fixup_chains
    fi ;;
  Linux-x86_64)
    clang "${args[@]}" -shared -Wl,--exclude-libs,ALL -Wl,--gc-sections -s \
      node/addon.c "$1/libssim.a" -pthread -lm -ldl -o "$2" ;;
  *) echo "Unsupported native host" >&2; exit 1 ;;
esac
