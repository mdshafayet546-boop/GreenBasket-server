export class AppError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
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
