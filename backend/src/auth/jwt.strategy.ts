import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

interface JwtPayload {
  sub: string;
  nip: string;
  nama: string;
  role: string;
  id_role: string;
  id_unit: string | null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'kemenkes_monev_ski_secret_key_2026',
    });
  }

  async validate(payload: JwtPayload) {
    return {
      id_user: payload.sub,
      nip_username: payload.nip,
      nama_lengkap: payload.nama,
      role: payload.role,
      id_role: payload.id_role,
      id_unit: payload.id_unit,
    };
  }
}