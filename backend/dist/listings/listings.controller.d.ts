import { ListingsService } from './listings.service.js';
import { CreateListingDto, UpdateListingDto } from './listing.dto.js';
export declare class ListingsController {
    private listingsService;
    constructor(listingsService: ListingsService);
    create(req: any, body: CreateListingDto): Promise<import("../database/models.js").Row>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
    update(id: string, req: any, body: UpdateListingDto): Promise<import("../database/models.js").Row>;
}
