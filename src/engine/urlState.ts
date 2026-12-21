import { GeneratorConfigSchema, type GeneratorConfig } from '../types/schema';

const HASH_PREFIX = 'config=';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes a validated GeneratorConfig into a URL-safe hash fragment (`#config=...`).
 * Stateless: never reads or writes localStorage / sessionStorage.
 */
export function encodeConfigToHash(config: GeneratorConfig): string {
  const validated = GeneratorConfigSchema.parse(config);
  const json = JSON.stringify(validated);
  const bytes = new TextEncoder().encode(json);
  return `#${HASH_PREFIX}${bytesToBase64Url(bytes)}`;
}

/**
 * Decodes and validates a GeneratorConfig from a URL hash string.
 * Returns `{ config, error: null }` on success, `{ config: null, error: null }` if no config hash is present,
 * or `{ config: null, error: string }` if the hash is malformed or fails Zod validation.
 */
export function decodeConfigFromHash(
  hash: string,
): { config: GeneratorConfig | null; error: string | null } {
  const trimmed = hash.replace(/^#/, '').trim();
  if (!trimmed) {
    return { config: null, error: null };
  }

  const params = trimmed.split('&');
  const configParam = params.find((p) => p.startsWith(HASH_PREFIX));
  if (!configParam) {
    return { config: null, error: null };
  }

  const encoded = configParam.slice(HASH_PREFIX.length);
  if (!encoded) {
    return { config: null, error: 'Lien de configuration vide.' };
  }

  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);
    const result = GeneratorConfigSchema.safeParse(parsed);
    if (!result.success) {
      return {
        config: null,
        error: 'Le lien partagé contient un schéma de configuration invalide.',
      };
    }
    return { config: result.data, error: null };
  } catch {
    return {
      config: null,
      error: 'Impossible de décoder le lien de configuration partagé.',
    };
  }
}

export function buildShareableUrl(config: GeneratorConfig, currentHref: string): string {
  const base = currentHref.split('#')[0] ?? currentHref;
  return `${base}${encodeConfigToHash(config)}`;
}
