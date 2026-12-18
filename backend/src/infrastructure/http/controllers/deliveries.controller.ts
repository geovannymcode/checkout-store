import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { GetDeliveryUseCase } from '../../../application/use-cases/delivery.use-cases';
import { unwrapOrThrow } from '../domain-error.mapper';
import { DeliveryResponse } from '../dto/delivery.dto';

@ApiTags('deliveries')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDeliveryUseCase) {}

  @Get(':id')
  @ApiOkResponse({ type: DeliveryResponse })
  @ApiNotFoundResponse()
  async findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<DeliveryResponse> {
    return DeliveryResponse.from(await unwrapOrThrow(this.getDelivery.execute(id)));
  }
}
