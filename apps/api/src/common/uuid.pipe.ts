import { HttpStatus, type PipeTransform } from '@nestjs/common';
import { apiError } from './api-error.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route ids must be UUIDs. Anything else is a 404, like an id that doesn't exist. */
export class UuidPipe implements PipeTransform<string, string> {
  constructor(private readonly what = 'Resource') {}

  transform(value: string): string {
    if (!UUID.test(value))
      throw apiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${this.what} not found.`);
    return value.toLowerCase();
  }
}
