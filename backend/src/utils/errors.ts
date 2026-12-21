export class AppError extends Error {
    public statusCode: number;
    public isOperational: boolean;

    constructor(message: string, statusCode: number) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

export class ValidationError extends AppError {
    public fieldErrors: Record<string, string>;

    constructor(message: string, fieldErrors?: Record<string, string>) {
        super(message, 400);
        this.fieldErrors = fieldErrors || {};
    }
}

export class NotFoundError extends AppError {
    constructor(message: string = 'Resource not found.') {
        super(message, 404);
    }
}

export class ConflictError extends AppError {
    constructor(message: string = 'Resource conflict') {
        super(message, 409);
    }
}

export class UnauthorizedError extends AppError {
    constructor(message: string = 'Not authorized') {
        super(message, 401);
    }
}

export class ForbiddenError extends AppError {
    constructor(message: string = 'Forbidden') {
        super(message, 403);
    }
}
