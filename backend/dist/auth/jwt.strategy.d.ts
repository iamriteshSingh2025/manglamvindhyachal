import { DatabaseService } from '../database/database.service.js';
import { Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
declare const JwtStrategy_base: new (...args: [opt: import("passport-jwt").StrategyOptionsWithRequest] | [opt: import("passport-jwt").StrategyOptionsWithoutRequest]) => Strategy & {
    validate(...args: any[]): unknown;
};
export declare class JwtStrategy extends JwtStrategy_base {
    private db;
    constructor(configService: ConfigService, db: DatabaseService);
    validate(payload: {
        sub: string;
        phone: string;
        role: string;
    }): Promise<{
        userId: string;
        phone: any;
        role: any;
    }>;
}
export {};
