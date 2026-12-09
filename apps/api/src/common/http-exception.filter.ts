import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export type ErrorBody = {
  statusCode: number;
  error: string;
  message: string;
  path: string;
};

/**
 * 모든 오류를 같은 모양({ statusCode, error, message, path })으로 응답한다.
 * 예상하지 못한 오류는 내용을 숨기고 500으로 바꾼 뒤 로그에 남긴다.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = '서버 오류가 났어요';
    let error = 'Internal Server Error';
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const b = body as { message?: string | string[]; error?: string };
        message = Array.isArray(b.message)
          ? b.message.join('; ')
          : (b.message ?? exception.message);
      }
      error = exception.name.replace(/Exception$/, '');
    } else {
      this.logger.error(
        exception instanceof Error ? exception.stack : exception,
      );
    }
    if (res.headersSent) return;
    const payload: ErrorBody = {
      statusCode: status,
      error,
      message,
      path: req.url,
    };
    res.status(status).json(payload);
  }
}
