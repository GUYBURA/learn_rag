// Minimal readers for untrusted JSON. Each one narrows `unknown` or throws a DataError naming the path.

export class DataError extends Error {
  override name = 'DataError'
}

export function fail(path: string, message: string): never {
  throw new DataError(`${path}: ${message}`)
}

export function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'expected an object')
  return value as Record<string, unknown>
}

export function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, 'expected an array')
  return value
}

export function str(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'expected a string')
  return value
}

export function num(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'expected a finite number')
  return value
}

export function int(value: unknown, path: string): number {
  const n = num(value, path)
  if (!Number.isInteger(n) || n < 0) fail(path, 'expected a non-negative integer')
  return n
}

export function numbers(value: unknown, path: string): number[] {
  return list(value, path).map((v, i) => num(v, `${path}[${i}]`))
}

export function strings(value: unknown, path: string): string[] {
  return list(value, path).map((v, i) => str(v, `${path}[${i}]`))
}

export function point(value: unknown, path: string): readonly [number, number] {
  const [x, y, ...rest] = numbers(value, path)
  if (x === undefined || y === undefined || rest.length > 0) fail(path, 'expected [x, y]')
  return [x, y]
}

export function oneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  const s = str(value, path)
  if (!(options as readonly string[]).includes(s)) fail(path, `expected one of ${options.join(', ')}`)
  return s as T
}
