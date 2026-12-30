#define NAPI_VERSION 8
#include <math.h>
#include <node_api.h>
#include "ssim.h"

#if defined(__linux__) && defined(__x86_64__)
#include <cpuid.h>
// Check the Blood x86-64-v3 baseline and OS support before calling any
// code from the archive. Compile this adapter for baseline x86-64.
static bool supported(void) {
    unsigned a, b, c, d;
    const unsigned v2 = (1u<<0)|(1u<<9)|(1u<<13)|(1u<<19)|(1u<<20)|(1u<<23);
    const unsigned v3 = (1u<<12)|(1u<<22)|(1u<<27)|(1u<<28)|(1u<<29);
    if (!__get_cpuid(1, &a, &b, &c, &d) || (c & (v2|v3)) != (v2|v3)) return false;
    __asm__ volatile ("xgetbv" : "=a"(a), "=d"(d) : "c"(0));
    if ((a & 6) != 6) return false;
    const unsigned ext = (1u<<0)|(1u<<5);
    const unsigned features = (1u<<3)|(1u<<5)|(1u<<8);
    return __get_cpuid(0x80000001, &a, &b, &c, &d) && (c & ext) == ext &&
           __get_cpuid_count(7, 0, &a, &b, &c, &d) && (b & features) == features;
}
#elif defined(__APPLE__) && defined(__aarch64__)
static bool supported(void) { return true; } // All supported Macs have NEON.
#else
#error Unsupported SSIM target
#endif

static bool integer(napi_env env, napi_value x, uint32_t limit, uint32_t *out) {
    double v;
    if (napi_get_value_double(env, x, &v) != napi_ok || !(v >= 0 && v <= limit)) return false;
    *out = (uint32_t)v;
    return v == *out;
}

static napi_value run(napi_env env, napi_callback_info info) {
    napi_value args[6], out, buffer;
    size_t argc = 6, len[2];
    void *p[2];
    uint32_t w, h, prep;
    if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 5 ||
        !integer(env, args[2], 16384, &w) || !integer(env, args[3], 16384, &h) ||
        w < 11 || h < 11 || !integer(env, args[4], 1, &prep)) goto bad;

    // Node-API returns the actual view pointer including its byte offset.
    // No JS callbacks or async work between borrowing and the trap check.
    for (int i = 0; i < 2; i++) {
        napi_typedarray_type type;
        bool ordinary, detached;
        if (napi_get_typedarray_info(env, args[i], &type, &len[i], &p[i], &buffer, NULL) != napi_ok ||
            (i == 0 ? (type != napi_uint8_array && type != napi_uint8_clamped_array)
                    : type != napi_float64_array) || !p[i] ||
            napi_is_arraybuffer(env, buffer, &ordinary) != napi_ok || !ordinary ||
            napi_is_detached_arraybuffer(env, buffer, &detached) != napi_ok || detached) goto bad;
    }
    const size_t f0 = ((w < h ? w : h) + 128) / 256, f = f0 ? f0 : 1;
    const size_t n = ((w+f-1)/f) * ((h+f-1)/f);
    if (len[0] != 4*w*h || len[1] != 8*(n+4)) goto bad;
    const uintptr_t a = (uintptr_t)p[0], b = (uintptr_t)p[1];
    if (b % _Alignof(double) || (a <= b ? b-a < len[0] : a-b < len[1]*sizeof(double))) goto bad;

    const double v = ssim_run(p[0], len[0], p[1], len[1], w, h, prep);
    if (blood_last_trap_code() || !isfinite(v) || v < -2 || v > 2 || (prep && v != 0)) goto bad;
    if (napi_create_double(env, v, &out) == napi_ok) return out;
bad:
    napi_throw_error(env, NULL, "Invalid buffers or Blood failure");
    return NULL;
}

NAPI_MODULE_INIT() {
    (void)exports;
    napi_value fn;
    if (!supported()) {
        napi_throw_error(env, NULL, "SSIM requires x86-64-v3 on Linux");
        return NULL;
    }
    if (napi_create_function(env, "run", NAPI_AUTO_LENGTH, run, NULL, &fn) != napi_ok) return NULL;
    return fn;
}
