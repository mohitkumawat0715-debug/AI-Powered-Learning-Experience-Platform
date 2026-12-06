import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SafeUser } from '../types/authenticated-user.type';

/**
 * Attaches req.user when a valid Bearer JWT is supplied,
 * but never rejects unauthenticated requests (returns null).
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  override handleRequest<TUser = SafeUser | null>(
    _err: unknown,
    user: TUser,
  ): TUser {
    return (user || null) as TUser;
  }
}
