import { Injectable, UnauthorizedException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService, private db: DatabaseService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'panda_marketplace_jwt_secret_change_in_production',
    });
  }

  async validate(payload: { sub: string; phone: string; role: string }) {
    const user = await this.db.user.findOne({ filter: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('Account not found.');
    return { userId: user.id, phone: user.phone, role: user.role };
  }
}
