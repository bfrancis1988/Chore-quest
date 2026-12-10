// Small typed validators for callable input. Every callable parses `request.data` (unknown) through these,
// so handlers only ever see typed values. Failures throw HttpsError('invalid-argument').
import { HttpsError } from 'firebase-functions/https';

export type Input = Readonly<Record<string, unknown>>;

export function invalid(message: string): never {
  throw new HttpsError('invalid-argument', message);
}

export function asObject(data: unknown): Input {
  if (data === undefined || data === null) return {};
  if (typeof data !== 'object' || Array.isArray(data)) invalid('request data must be an object');
  return data as Input;
}

export interface StringOpts {
  readonly min?: number;
  readonly max?: number;
  readonly pattern?: RegExp;
  /** Trim before checking (default true). */
  readonly trim?: boolean;
}

// Control characters are never valid in names or titles.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function checkString(key: string, value: unknown, opts: StringOpts): string {
  if (typeof value !== 'string') invalid(`${key} must be a string`);
  const s = opts.trim === false ? value : value.trim();
  const min = opts.min ?? 1;
  const max = opts.max ?? 200;
  if (s.length < min) invalid(`${key} must be at least ${min} characters`);
  if (s.length > max) invalid(`${key} must be at most ${max} characters`);
  if (CONTROL_CHARS.test(s)) invalid(`${key} contains invalid characters`);
  if (opts.pattern && !opts.pattern.test(s)) invalid(`${key} has an invalid format`);
  return s;
}

export function reqString(o: Input, key: string, opts: StringOpts = {}): string {
  return checkString(key, o[key], opts);
}

export function optString(o: Input, key: string, opts: StringOpts = {}): string | undefined {
  const v = o[key];
  return v === undefined || v === null ? undefined : checkString(key, v, opts);
}

export function reqEnum<T extends string>(o: Input, key: string, values: readonly T[]): T {
  const v = o[key];
  const found = values.find((x) => x === v);
  if (found === undefined) invalid(`${key} must be one of ${values.join(', ')}`);
  return found;
}

export function optEnum<T extends string>(o: Input, key: string, values: readonly T[]): T | undefined {
  const v = o[key];
  return v === undefined || v === null ? undefined : reqEnum(o, key, values);
}

export interface IntOpts {
  readonly min?: number;
  readonly max?: number;
}

function checkInt(key: string, value: unknown, opts: IntOpts): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) invalid(`${key} must be an integer`);
  if (opts.min !== undefined && value < opts.min) invalid(`${key} must be >= ${opts.min}`);
  if (opts.max !== undefined && value > opts.max) invalid(`${key} must be <= ${opts.max}`);
  return value;
}

export function reqInt(o: Input, key: string, opts: IntOpts = {}): number {
  return checkInt(key, o[key], opts);
}

export function optInt(o: Input, key: string, opts: IntOpts = {}): number | undefined {
  const v = o[key];
  return v === undefined || v === null ? undefined : checkInt(key, v, opts);
}

export function optBool(o: Input, key: string): boolean | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'boolean') invalid(`${key} must be a boolean`);
  return v;
}

export function reqArray(o: Input, key: string, opts: { readonly min?: number; readonly max: number }): readonly unknown[] {
  const v = o[key];
  if (!Array.isArray(v)) invalid(`${key} must be an array`);
  const arr: readonly unknown[] = v;
  if (arr.length < (opts.min ?? 0)) invalid(`${key} must have at least ${opts.min ?? 0} items`);
  if (arr.length > opts.max) invalid(`${key} must have at most ${opts.max} items`);
  return arr;
}

export function reqStringArray(o: Input, key: string, opts: { readonly min?: number; readonly max: number; readonly item: StringOpts; readonly unique?: boolean }): string[] {
  const arr = reqArray(o, key, opts).map((v, i) => checkString(`${key}[${i}]`, v, opts.item));
  if (opts.unique && new Set(arr).size !== arr.length) invalid(`${key} must not contain duplicates`);
  return arr;
}

export function reqEnumArray<T extends string>(o: Input, key: string, values: readonly T[], opts: { readonly min?: number; readonly max: number }): T[] {
  return reqArray(o, key, opts).map((v, i) => {
    const found = values.find((x) => x === v);
    if (found === undefined) invalid(`${key}[${i}] must be one of ${values.join(', ')}`);
    return found;
  });
}

export function optIntArray(o: Input, key: string, opts: { readonly max: number; readonly item: IntOpts; readonly unique?: boolean }): number[] | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  const arr = reqArray(o, key, opts).map((x, i) => checkInt(`${key}[${i}]`, x, opts.item));
  if (opts.unique && new Set(arr).size !== arr.length) invalid(`${key} must not contain duplicates`);
  return arr;
}

// ---------------------------------------------------------------------------
// Shared formats
// ---------------------------------------------------------------------------

/** Firestore auto ids and our own ids: letters, digits, '_' and '-'. */
export const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
export const ID_OPTS: StringOpts = { min: 1, max: 128, pattern: ID_PATTERN };
export const PIN_PATTERN = /^\d{4}$/;
export const PIN_OPTS: StringOpts = { min: 4, max: 4, pattern: PIN_PATTERN, trim: false };
export const NICKNAME_OPTS: StringOpts = { min: 1, max: 20 };
export const FAMILY_NAME_OPTS: StringOpts = { min: 1, max: 40 };
