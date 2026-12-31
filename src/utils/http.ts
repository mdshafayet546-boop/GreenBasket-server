export class AppError extends Error {
  statusCode: number;
  details?: unknown;
  retryAfterSeconds?: number;

  constructor(
    statusCode: number,
    message: string,
    details?: unknown,
    options?: { retryAfterSeconds?: number }
  ) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const ok = <T>(data: T, message = "Success") => ({
  success: true,
  message,
  data,
});

export const fail = (message: string, details?: unknown) => ({
  success: false,
  message,
  ...(details === undefined ? {} : { details }),
});
