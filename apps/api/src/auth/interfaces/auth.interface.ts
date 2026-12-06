import { Role } from '@prisma/client';
import { SafeUser } from '../../common/types/authenticated-user.type';

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  email: string;
  role: Role;
  jti: string;
  type: 'refresh';
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: SafeUser;
}
