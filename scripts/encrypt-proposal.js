const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ITERATIONS = 100000;
const KEY_LEN = 32; // 256 bits for AES-256-GCM
const DIGEST = 'sha256';

function encrypt(plainText, pin) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pin, salt, ITERATIONS, KEY_LEN, DIGEST);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    authTag,
    encryptedData: encrypted,
    iterations: ITERATIONS
  };
}

function main() {
  const args = process.argv.slice(2);
  const pin = (args[0] || process.env.PROPOSAL_PIN || '').trim();
  const sourcePath = args[1];
  const targetPath = args[2];

  if (!pin || !sourcePath || !targetPath) {
    console.error(
      'Usage: node scripts/encrypt-proposal.js <pin> <sourceHtmlPath> <targetHtmlPath>'
    );
    process.exit(1);
  }

  const resolvedSource = path.resolve(sourcePath);
  const resolvedTarget = path.resolve(targetPath);

  if (!fs.existsSync(resolvedSource)) {
    console.error(`Error: Source HTML file not found: ${resolvedSource}`);
    process.exit(1);
  }
  if (!fs.existsSync(resolvedTarget)) {
    console.error(`Error: Target HTML file not found: ${resolvedTarget}`);
    process.exit(1);
  }

  const plainText = fs.readFileSync(resolvedSource, 'utf8');
  const payload = encrypt(plainText, pin);

  let targetHtml = fs.readFileSync(resolvedTarget, 'utf8');
  const configRegex = /const\s+ENCRYPTED_CONFIG\s*=\s*\{[\s\S]*?\};/;

  if (!configRegex.test(targetHtml)) {
    console.error(
      `Error: Could not find const ENCRYPTED_CONFIG = { ... }; in ${resolvedTarget}`
    );
    process.exit(1);
  }

  targetHtml = targetHtml.replace(
    configRegex,
    `const ENCRYPTED_CONFIG = ${JSON.stringify(payload, null, 2)};`
  );

  fs.writeFileSync(resolvedTarget, targetHtml, 'utf8');
  console.log(
    `Encrypted ${path.basename(resolvedSource)} (${Buffer.byteLength(plainText, 'utf8')} bytes) into ${resolvedTarget} [PIN redacted].`
  );
}

main();
