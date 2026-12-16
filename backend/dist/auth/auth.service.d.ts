import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { Role } from '../database/models.js';
export declare class AuthService {
    private db;
    private jwtService;
    constructor(db: DatabaseService, jwtService: JwtService);
    requestOtp(phone: string): Promise<{
        message: string;
        otp?: string;
    }>;
    verifyOtp(phone: string, otp: string, role?: Role): Promise<{
        accessToken: string;
        user: object;
    }>;
    me(userId: string): Promise<{
        hasKyc: boolean;
        id: string;
    }>;
}
