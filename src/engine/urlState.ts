import { GeneratorConfigSchema, type GeneratorConfig } from '../types/schema';
import { normalizeConfig } from './compiler';

const HASH_PREFIX = 'config=';

/**
 * Taille maximale (caractères) du paramètre `config=` accepté. Une config v1.1 avec un
 * `projectContext` au maximum de ses bornes tient largement sous cette limite.
 */
export const MAX_CONFIG_HASH_LENGTH = 32_768;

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
 * `projectContext` n'est inclus que si `includeProjectContext` vaut `true` (opt-in explicite).
 */
export function encodeConfigToHash(config: GeneratorConfig, includeProjectContext = false): string {
  const { projectContext, ...rest } = config;
  const keepContext = includeProjectContext && projectContext !== undefined;
  const validated = GeneratorConfigSchema.parse(
    keepContext ? { ...rest, version: '1.1', projectContext } : { ...rest, version: '1.0' },
  );
  const json = JSON.stringify(validated);
  const bytes = new TextEncoder().encode(json);
  return `#${HASH_PREFIX}${bytesToBase64Url(bytes)}`;
}

export interface DecodedConfigHash {
  config: GeneratorConfig | null;
  error: string | null;
  /** Avertissements de normalisation (présent uniquement si une config a été décodée). */
  warnings?: string[];
}

/**
 * Decodes and validates a GeneratorConfig from a URL hash string (entrée NON FIABLE).
 * Returns `{ config, error: null, warnings }` on success, `{ config: null, error: null }` if no config hash
 * is present, or `{ config: null, error: string }` if the hash is malformed, too large or invalid.
 */
export function decodeConfigFromHash(hash: string): DecodedConfigHash {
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
  if (encoded.length > MAX_CONFIG_HASH_LENGTH) {
    return {
      config: null,
      error: `Lien de configuration trop volumineux (${encoded.length} caractères > ${MAX_CONFIG_HASH_LENGTH}).`,
    };
  }

  let parsed: unknown;
  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(json);
  } catch {
    return {
      config: null,
      error: 'Impossible de décoder le lien de configuration partagé.',
    };
  }

  try {
    const { config, warnings } = normalizeConfig(parsed);
    return { config, error: null, warnings };
  } catch {
    return {
      config: null,
      error: 'Le lien partagé contient un schéma de configuration invalide.',
    };
  }
}

/** Lien à partager : toujours la racine du site, quelle que soit la page courante. */
export function buildShareableUrl(
  config: GeneratorConfig,
  currentHref: string,
  includeProjectContext = false,
): string {
  return `${new URL('/', currentHref).href}${encodeConfigToHash(config, includeProjectContext)}`;
}
