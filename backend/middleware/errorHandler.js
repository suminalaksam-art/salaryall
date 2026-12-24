export class HttpError extends Error {
  constructor(status, message, details = undefined) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorHandler(err, _req, res, _next) {
  let status = err.status && Number.isInteger(err.status) ? err.status : 500;
  let message = err.message || 'Unexpected server error';

  // Map SQLite constraint failures cleanly to HTTP 409 Conflict
  if (status === 500 && typeof err.message === 'string') {
    if (err.message.includes('UNIQUE constraint failed')) {
      status = 409;
      if (err.message.includes('users.email')) {
        message = 'Email is already registered';
      } else if (err.message.includes('employees.employee_code')) {
        message = 'Employee code already exists';
      } else if (err.message.includes('departments.name')) {
        message = 'Department already exists';
      } else if (err.message.includes('designations.title')) {
        message = 'Designation already exists';
      } else {
        message = 'A record with these unique details already exists';
      }
    } else if (err.message.includes('FOREIGN KEY constraint failed')) {
      status = 409;
      message = 'Cannot complete action because referenced records exist or are missing';
    }
  }

  if (
    status >= 500 &&
    !(err instanceof HttpError && status === 503) &&
    process.env.NODE_ENV === 'production'
  ) {
    message = 'Internal server error';
  }

  if (status >= 500) {
    console.error('[api-error]', err);
  }

  res.status(status).json({
    error: message,
    ...(err.details ? { details: err.details } : {}),
  });
}
