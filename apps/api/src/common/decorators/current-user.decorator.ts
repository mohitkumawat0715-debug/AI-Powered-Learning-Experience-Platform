import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import {
  AuthenticatedRequest,
  SafeUser,
} from '../types/authenticated-user.type';

export const CurrentUser = createParamDecorator(
  <K extends keyof SafeUser>(
    data: K | undefined,
    ctx: ExecutionContext,
  ): SafeUser | SafeUser[K] => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    return data ? user[data] : user;
  },
);
