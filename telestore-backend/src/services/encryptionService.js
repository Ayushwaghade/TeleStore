import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const ALGORITHM = 'aes-256-gcm';

let KEY;
if (process.env.ENCRYPTION_KEY) {
  const rawKey = process.env.ENCRYPTION_KEY;
  // If it's a valid 64-character (32-byte) hex string, parse it.
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    KEY = Buffer.from(rawKey, 'hex');
  } else {
    // Otherwise, generate a 32-byte key by hashing the input string
    KEY = crypto.createHash('sha256').update(rawKey).digest();
  }
} else {
  console.warn('WARNING: ENCRYPTION_KEY environment variable is not set. Using a temporary key.');
  KEY = crypto.randomBytes(32);
}


/**
 * Encrypts a Buffer using AES-256-GCM (if enabled).
 */
export function encrypt(buffer) {
  if (process.env.ENCRYPTION_ENABLED === 'false') {
    return {
      encrypted: buffer,
      iv: 'none'
    };
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  
  return {
    encrypted: Buffer.concat([authTag, encrypted]), // Prepend 16-byte auth tag
    iv: iv.toString('hex')
  };
}

/**
 * Decrypts a Buffer using AES-256-GCM.
 * Automatically bypasses decryption if the file chunk has iv='none'.
 */
export function decrypt(encryptedBuffer, ivHex) {
  if (ivHex === 'none') {
    return encryptedBuffer;
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = encryptedBuffer.subarray(0, 16);
  const ciphertext = encryptedBuffer.subarray(16);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(authTag);
  
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
