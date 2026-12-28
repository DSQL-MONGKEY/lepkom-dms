export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function assertFound<T>(
  value: T | null | undefined,
  message = 'Data tidak ditemukan'
): asserts value is T {
  if (value === null || value === undefined) {
    throw new AppError(404, 'NOT_FOUND', message);
  }
}

export function assertAllowed(
  condition: unknown,
  message = 'Anda tidak memiliki akses'
): asserts condition {
  if (!condition) {
    throw new AppError(403, 'FORBIDDEN', message);
  }
}
