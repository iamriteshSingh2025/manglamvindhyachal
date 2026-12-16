import type { Document, IndexDescription } from 'mongodb';
export declare enum Role {
    USER = "USER",
    VENDOR = "VENDOR",
    ADMIN = "ADMIN"
}
export declare enum VerificationStatus {
    PENDING = "PENDING",
    VERIFIED = "VERIFIED",
    REJECTED = "REJECTED"
}
export declare enum BookingStatus {
    PENDING = "PENDING",
    CONFIRMED = "CONFIRMED",
    COMPLETED = "COMPLETED",
    CANCELLED = "CANCELLED",
    DISPUTED = "DISPUTED"
}
export type ModelName = 'user' | 'vendorProfile' | 'listing' | 'availabilitySlot' | 'booking' | 'payment' | 'review' | 'message' | 'panda';
export interface Row {
    id: string;
    [field: string]: any;
}
export interface Relation {
    model: ModelName;
    local: string;
    foreign: string;
    many?: boolean;
}
interface Model {
    fields: Record<string, Document>;
    required: string[];
    defaults: Record<string, unknown>;
    updated?: boolean;
    indexes: IndexDescription[];
    relations: Record<string, Relation>;
    references?: Record<string, ModelName>;
}
export declare const models: Record<ModelName, Model>;
export declare const modelDefinitions: Record<ModelName, Model>;
export declare function validatorFor(name: ModelName): {
    $jsonSchema: {
        bsonType: string;
        required: string[];
        additionalProperties: boolean;
        properties: {
            updatedAt?: {
                bsonType: string;
            } | undefined;
            _id: {
                bsonType: string;
            };
            _version: {
                bsonType: string[];
            };
            createdAt: {
                bsonType: string;
            };
        };
    };
};
export {};
