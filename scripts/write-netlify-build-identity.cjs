const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

// Netlify provides both identifiers at build time. Bundle this release's
// identity only; the private function still verifies it independently.
const { DEPLOY_ID: deployId, COMMIT_REF: commit } = process.env;
if (!/^[a-f0-9]{24}$/.test(deployId || '') || !/^[a-f0-9]{40}$/.test(commit || '')) {
  throw new Error('Netlify deployment identity is missing or invalid');
}
const target = join(__dirname, '../netlify/functions/release-attestation/attestation-build-identity.json');
writeFileSync(target, JSON.stringify({ deployId, commit }) + '\n');
