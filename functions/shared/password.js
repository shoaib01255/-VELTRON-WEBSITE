
const ITERATIONS = 100000;
const HASH_NAME = "pbkdf2_sha256";

function toBase64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);

  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

async function derivePassword(password, pepper, salt) {
  const encoder = new TextEncoder();

  const pepperKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pepper),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const pepperedPassword = await crypto.subtle.sign(
    "HMAC",
    pepperKey,
    encoder.encode(password)
  );

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    pepperedPassword,
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: ITERATIONS,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
}

export async function hashPassword(password, pepper) {
  if (
    typeof pepper !== "string" ||
    new TextEncoder().encode(pepper).length < 32
  ) {
    throw new Error("Password pepper is not configured.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const derived = await derivePassword(
    password,
    pepper,
    salt
  );

  return [
    HASH_NAME,
    ITERATIONS,
    toBase64Url(salt),
    toBase64Url(new Uint8Array(derived))
  ].join("$");
}

export async function verifyPassword(password, storedHash, pepper) {
  try {
    const parts = storedHash.split("$");

    if (
      parts.length !== 4 ||
      parts[0] !== HASH_NAME ||
      Number(parts[1]) !== ITERATIONS
    ) {
      return false;
    }

    const salt = fromBase64Url(parts[2]);
    const expected = fromBase64Url(parts[3]);

    if (salt.length !== 16 || expected.length !== 32) {
      return false;
    }

    const actual = new Uint8Array(
      await derivePassword(password, pepper, salt)
    );

    let difference = 0;

    for (let i = 0; i < actual.length; i++) {
      difference |= actual[i] ^ expected[i];
    }

    return difference === 0;

  } catch {
    return false;
  }
}
