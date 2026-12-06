import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import {
  SAFE_USER_SELECT,
  SafeUser,
} from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import {
  AuthResponse,
  AuthTokens,
  JwtPayload,
  RefreshTokenPayload,
} from './interfaces/auth.interface';

const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  /**
   * Tracks rotated/consumed refresh token JTIs (jti -> expiration timestamp in ms)
   * to enforce single-use refresh token rotation without altering schema.prisma.
   */
  private readonly revokedRefreshTokens = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: dto.role ?? Role.STUDENT,
      },
      select: SAFE_USER_SELECT,
    });

    const tokens = await this.generateTokens(user);
    return { user, ...tokens };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const userRecord = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        ...SAFE_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!userRecord) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      userRecord.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user: SafeUser = {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      role: userRecord.role,
      avatarUrl: userRecord.avatarUrl,
      bio: userRecord.bio,
      createdAt: userRecord.createdAt,
      updatedAt: userRecord.updatedAt,
    };

    const tokens = await this.generateTokens(user);
    return { user, ...tokens };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResponse> {
    this.pruneExpiredRevokedTokens();

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        dto.refreshToken,
        { secret: this.getRefreshSecret() },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.jti) {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    if (this.revokedRefreshTokens.has(payload.jti)) {
      throw new UnauthorizedException(
        'Refresh token has already been used or revoked',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    // Rotate: mark consumed refresh token JTI as revoked until its expiry
    const expiresAtMs = payload.exp
      ? payload.exp * 1000
      : Date.now() + 7 * 24 * 60 * 60 * 1000;
    this.revokedRefreshTokens.set(payload.jti, expiresAtMs);

    const tokens = await this.generateTokens(user);
    return { user, ...tokens };
  }

  async getMe(userId: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return user;
  }

  private async generateTokens(user: SafeUser): Promise<AuthTokens> {
    const accessPayload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      jti: randomUUID(),
      type: 'refresh',
    };

    const accessSecret = this.configService.getOrThrow<string>('JWT_SECRET');
    const accessExpiresIn = (this.configService.get<string>('JWT_EXPIRES_IN') ??
      '15m') as JwtSignOptions['expiresIn'];
    const refreshExpiresIn = (this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
    ) ?? '7d') as JwtSignOptions['expiresIn'];

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.getRefreshSecret(),
        expiresIn: refreshExpiresIn,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private getRefreshSecret(): string {
    const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (refreshSecret) {
      return refreshSecret;
    }
    const accessSecret = this.configService.getOrThrow<string>('JWT_SECRET');
    return `${accessSecret}_refresh`;
  }

  private pruneExpiredRevokedTokens(): void {
    const now = Date.now();
    for (const [jti, expMs] of this.revokedRefreshTokens.entries()) {
      if (expMs <= now) {
        this.revokedRefreshTokens.delete(jti);
      }
    }
  }
}
