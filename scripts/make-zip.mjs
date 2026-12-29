import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const distDir = path.resolve('dist');
const outZip = path.resolve('neon-last-stand.zip');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run npm run build first.');
  process.exit(1);
}

if (fs.existsSync(outZip)) {
  fs.unlinkSync(outZip);
}

let totalFiles = 0;
let totalBytes = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      totalFiles++;
      totalBytes += fs.statSync(full).size;
    }
  }
}
walk(distDir);

if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${distDir}\\*' -DestinationPath '${outZip}' -Force"`,
    { stdio: 'inherit' }
  );
} else {
  execSync(`cd "${distDir}" && zip -r "${outZip}" .`, { stdio: 'inherit' });
}

const zipBytes = fs.statSync(outZip).size;
console.log(`\nGame zip created: ${outZip}`);
console.log(`Files: ${totalFiles} (limit: 1500)`);
console.log(`Uncompressed: ${(totalBytes / 1024).toFixed(1)} KB | ZIP: ${(zipBytes / 1024).toFixed(1)} KB (limit: 20 MB mobile / 50 MB initial)`);
