const output = document.getElementById('scores')
const labels = ['Black and white', 'Black and black', 'Ramp 1 and ramp 2', 'Black and ramp 2']

window.__TAURI__.core.invoke('compare_batch').then(values => {
  for (const [i, value] of values.entries()) {
    const item = document.createElement('li')
    item.textContent = labels[i] + ' — ' + value.toPrecision(10)
    output.append(item)
  }
  if (window.__SSIM_SMOKE__) return window.__TAURI__.core.invoke('finish_smoke', {values})
}).catch(error => { output.textContent = String(error) })
