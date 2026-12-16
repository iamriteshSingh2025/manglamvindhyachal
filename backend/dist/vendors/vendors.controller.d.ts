import { VendorsService } from './vendors.service.js';
import { CreatePandaDto } from '../pandas/panda.dto.js';
import { PandasService } from '../pandas/pandas.service.js';
import { SetAvailabilityDto } from './availability.dto.js';
export declare class VendorsController {
    private vendorsService;
    private pandasService;
    constructor(vendorsService: VendorsService, pandasService: PandasService);
    search(category?: string, language?: string, minPrice?: string, maxPrice?: string, minRating?: string, date?: string): Promise<import("../database/models.js").Row[]>;
    getMyProfile(req: any): Promise<import("../database/models.js").Row>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
    submitKyc(req: any, body: CreatePandaDto): Promise<import("../database/models.js").Row>;
    getAvailability(id: string, date?: string): Promise<import("../database/models.js").Row[]>;
    setAvailability(id: string, req: any, body: SetAvailabilityDto): Promise<{
        count: number;
    }>;
}
