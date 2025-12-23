const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

const fromHex = (hex: string) => {
  const normalized = hex.startsWith('0x') ? hex.slice(2) : hex;
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
};

const deriveKey = async (address: string) => {
  const normalized = address.toLowerCase();
  const seed = textEncoder.encode(normalized);
  const hash = await crypto.subtle.digest('SHA-256', seed);
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
};

export const encryptDocumentBody = async (plainText: string, address: string) => {
  const key = await deriveKey(address);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = textEncoder.encode(plainText);
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `${toHex(iv)}:${toHex(new Uint8Array(cipherBuffer))}`;
};

export const decryptDocumentBody = async (payload: string, address: string) => {
  if (!payload) {
    return '';
  }
  const [ivHex, cipherHex] = payload.split(':');
  if (!ivHex || !cipherHex) {
    throw new Error('Invalid encrypted payload format.');
  }
  const key = await deriveKey(address);
  const iv = fromHex(ivHex);
  const cipher = fromHex(cipherHex);
  const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return textDecoder.decode(plainBuffer);
};
