import { Role } from '../../database/models.js';
export declare class RequestOtpDto {
    phone: string;
}
export declare class VerifyOtpDto {
    phone: string;
    otp: string;
    role?: Role;
}
