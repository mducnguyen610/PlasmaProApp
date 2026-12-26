import { Body, Controller, Get, HttpCode, Ip, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, Public } from './guard.js';
import { AuthService } from './service.js';
import type { User } from './user.js';

class Login {
  @ApiProperty({ example: 'bacsi1' }) @IsString() @IsNotEmpty() @MaxLength(100) username!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) password!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(100) deviceName?: string;
}
class Refresh {
  @ApiProperty() @IsString() @MaxLength(200) refreshToken!: string;
}
class ChangePassword {
  @ApiProperty() @IsString() @MaxLength(200) currentPassword!: string;
  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) @MaxLength(200) newPassword!: string;
}
class Activate {
  @ApiProperty({ example: 'bn003' }) @IsString() @IsNotEmpty() @MaxLength(100) username!: string;
  @ApiProperty({ example: '123456' }) @Matches(/^\d{6}$/) code!: string;
  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) @MaxLength(200) password!: string;
}

@ApiTags('Đăng nhập')
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Post('login') @HttpCode(200)
  login(@Body() body: Login, @Ip() address: string) {
    return this.auth.login(body.username, body.password, body.deviceName, address);
  }

  @Public() @Post('refresh') @HttpCode(200)
  refresh(@Body() body: Refresh) {
    return this.auth.refresh(body.refreshToken);
  }

  @Public() @Post('activate') @HttpCode(204)
  activate(@Body() body: Activate) {
    return this.auth.activate(body.username, body.code, body.password);
  }

  @SkipThrottle() @ApiBearerAuth() @Post('logout') @HttpCode(204)
  logout(@CurrentUser() user: User) {
    return this.auth.logout(user);
  }

  @ApiBearerAuth() @Post('password') @HttpCode(200)
  password(@CurrentUser() user: User, @Body() body: ChangePassword) {
    return this.auth.changePassword(user, body.currentPassword, body.newPassword);
  }

  @SkipThrottle() @ApiBearerAuth() @Get('me')
  me(@CurrentUser() { sessionId, ...user }: User) {
    return user;
  }
}
