import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { GetCustomerUseCase, UpsertCustomerUseCase } from '../../../application/use-cases/customer.use-cases';
import { unwrapOrThrow } from '../domain-error.mapper';
import { CustomerRequest, CustomerResponse } from '../dto/customer.dto';

@ApiTags('customers')
@Controller('customers')
export class CustomersController {
  constructor(
    private readonly upsertCustomer: UpsertCustomerUseCase,
    private readonly getCustomer: GetCustomerUseCase,
  ) {}

  @Post()
  @ApiCreatedResponse({ type: CustomerResponse, description: 'Customer created' })
  @ApiOkResponse({ type: CustomerResponse, description: 'Existing customer (same email) updated' })
  async upsert(
    @Body() request: CustomerRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CustomerResponse> {
    const { customer, created } = await unwrapOrThrow(this.upsertCustomer.execute(request.toDetails()));
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return CustomerResponse.from(customer);
  }

  @Get(':id')
  @ApiOkResponse({ type: CustomerResponse })
  @ApiNotFoundResponse()
  async findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<CustomerResponse> {
    return CustomerResponse.from(await unwrapOrThrow(this.getCustomer.execute(id)));
  }
}
