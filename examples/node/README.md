# Offline Node.js consumer

Use Node.js 22.14 or newer and a tarball containing the addon for your host.
From this directory, after packing the libraries, run

```sh
npm install --offline --ignore-scripts --no-audit --no-fund ../../.local/packages/oliverj-ssim-blood-0.1.0.tgz
npm start
```

The program imports the installed package by name. It prints four mean SSIM
scores for 11 × 11 RGBA8 images in the order black versus white, black versus
itself, one byte ramp versus another, then black versus the second ramp.
Replace the fixtures with decoded images of equal dimensions for your own data.
