export function dims(w,h) {
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<11||Math.max(w,h)>16384) throw RangeError('Dimensions');
  const f=Math.max(1,Math.round(Math.min(w,h)/256));
  return [4*w*h, 8*Math.ceil(w/f)*Math.ceil(h/f)+32];
}
