import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { GetAcceptanceTokensUseCase } from '../../../application/use-cases/get-acceptance-tokens.use-case';
import { HandlePaymentEventUseCase } from '../../../application/use-cases/handle-payment-event.use-case';
import { unwrapOrThrow } from '../domain-error.mapper';
import { AcceptanceTokensResponse } from '../dto/acceptance.dto';

@ApiTags('payment-gateway')
@Controller()
export class PaymentGatewayController {
  constructor(
    private readonly getAcceptanceTokens: GetAcceptanceTokensUseCase,
    private readonly handlePaymentEvent: HandlePaymentEventUseCase,
  ) {}

  @Get('payment-gateway/acceptance-tokens')
  @ApiOkResponse({
    type: AcceptanceTokensResponse,
    description: 'Contracts the customer must accept before paying, with links to read them',
  })
  async acceptanceTokens(): Promise<AcceptanceTokensResponse> {
    return AcceptanceTokensResponse.from(await unwrapOrThrow(this.getAcceptanceTokens.execute()));
  }

  @Post('webhooks/payment-events')
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Event acknowledged' })
  @ApiUnauthorizedResponse({ description: 'Checksum does not match' })
  async paymentEvent(
    @Body() body: Record<string, unknown>,
    @Headers('x-event-checksum') checksumHeader?: string,
  ): Promise<{ received: true }> {
    await unwrapOrThrow(this.handlePaymentEvent.execute({ body, checksumHeader }));
    return { received: true };
  }
}
