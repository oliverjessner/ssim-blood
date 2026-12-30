#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.local/linux"
image=guest
prefix=
if [[ ${1:-} == extended ]]; then
  image=extended
  prefix=extended-
fi
for cpu in max max,-avx2; do
  timeout 150 qemu-system-x86_64 -machine q35,accel=tcg -cpu "$cpu" -smp 1 -m 768 \
    -nic none -nodefaults -display none -serial stdio -no-reboot \
    -kernel linux -initrd "$image.cpio" \
    -append 'rdinit=/init quiet console=ttyS0 panic=-1 random.trust_cpu=on' | tee "$prefix$cpu.log"
  grep -q '^SSIM-STATUS=0' "$prefix$cpu.log"
done
