#include <math.h>
#include <node_api.h>
#include "ssim.h"

// Synchronous test adapter for independent RGBA8 and Float64Array buffers.
static napi_value run(napi_env env, napi_callback_info info) {
    napi_value args[5], out, ab;
    size_t argc=5, n[2];
    void *p[2];
    uint32_t w,h,prep;
    bool ok;
    if(napi_get_cb_info(env,info,&argc,args,NULL,NULL)!=napi_ok || argc!=5 ||
        napi_get_value_uint32(env,args[2],&w)!=napi_ok ||
        napi_get_value_uint32(env,args[3],&h)!=napi_ok ||
        napi_get_value_uint32(env,args[4],&prep)!=napi_ok) goto bad;
    for(int i=0;i<2;i++) {
        napi_typedarray_type type;
        if(napi_get_typedarray_info(env,args[i],&type,&n[i],&p[i],&ab,NULL)!=napi_ok ||
            (i==0 ? (type!=napi_uint8_array && type!=napi_uint8_clamped_array) : type!=napi_float64_array) ||
            napi_is_arraybuffer(env,ab,&ok)!=napi_ok || !ok) goto bad;
    }
    double v=ssim_run(p[0],n[0],p[1],n[1],w,h,prep);
    if(blood_last_trap_code()!=0 || !isfinite(v) || v < -2.0) goto bad;
    if(napi_create_double(env,v,&out)==napi_ok) return out;
bad:
    napi_throw_error(env,NULL,"SSIM failed");
    return NULL;
}
NAPI_MODULE_INIT() {
    napi_value fn;
    if(napi_create_function(env,"run",NAPI_AUTO_LENGTH,run,NULL,&fn)!=napi_ok) return NULL;
    return fn;
}
