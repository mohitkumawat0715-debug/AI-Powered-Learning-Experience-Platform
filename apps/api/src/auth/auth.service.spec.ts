import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: {
    user: { findUnique: jest.Mock; create: jest.Mock };
  };
  let jwtMock: { signAsync: jest.Mock; verifyAsync: jest.Mock };

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    jwtMock = {
      signAsync: jest
        .fn()
        .mockResolvedValueOnce('mock-access-token')
        .mockResolvedValueOnce('mock-refresh-token'),
      verifyAsync: jest.fn(),
    };

    const configMock = {
      get: jest.fn((key: string) => {
        if (key === 'JWT_EXPIRES_IN') return '15m';
        if (key === 'JWT_REFRESH_EXPIRES_IN') return '7d';
        if (key === 'JWT_REFRESH_SECRET') return 'test_refresh_secret';
        return undefined;
      }),
      getOrThrow: jest.fn(() => 'test_access_secret'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('logs in a valid user and omits passwordHash from the response', async () => {
    const passwordHash = await bcrypt.hash('StrongPass123', 4);
    const now = new Date();

    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      name: 'Demo Student',
      email: 'student@demo.com',
      role: Role.STUDENT,
      avatarUrl: null,
      bio: null,
      createdAt: now,
      updatedAt: now,
      passwordHash,
    });

    const result = await service.login({
      email: 'student@demo.com',
      password: 'StrongPass123',
    });

    expect(result.accessToken).toBe('mock-access-token');
    expect(result.refreshToken).toBe('mock-refresh-token');
    expect(result.user.email).toBe('student@demo.com');
    expect('passwordHash' in result.user).toBe(false);
  });

  it('throws UnauthorizedException when password is invalid', async () => {
    const passwordHash = await bcrypt.hash('CorrectPass123', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      name: 'Demo Student',
      email: 'student@demo.com',
      role: Role.STUDENT,
      avatarUrl: null,
      bio: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      passwordHash,
    });

    await expect(
      service.login({
        email: 'student@demo.com',
        password: 'WrongPassword',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
