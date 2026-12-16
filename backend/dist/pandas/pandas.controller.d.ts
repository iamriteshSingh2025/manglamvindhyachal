import { CreatePandaDto } from './panda.dto.js';
import { PandasService } from './pandas.service.js';
export declare class PandasController {
    private readonly pandasService;
    constructor(pandasService: PandasService);
    create(req: any, createPandaDto: CreatePandaDto): Promise<import("../database/models.js").Row>;
    findAll(): Promise<import("../database/models.js").Row[]>;
    update(req: any, dto: CreatePandaDto): Promise<import("../database/models.js").Row>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
}
