import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import type { Customer, CustomerDetails } from '../../../domain/customer';
import { Trim } from './transformers';

export const COLOMBIAN_MOBILE = /^3\d{9}$/;

export class CustomerRequest {
  @ApiProperty({ example: 'ana.perez@example.com' })
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'Ana Pérez' })
  @Trim()
  @IsString()
  @Length(3, 80)
  @Matches(/^[\p{L}][\p{L} .'-]+$/u, { message: 'fullName must contain only letters, spaces and . \' -' })
  fullName!: string;

  @ApiProperty({ example: '3001234567', description: 'Colombian mobile number, 10 digits' })
  @Trim()
  @Matches(COLOMBIAN_MOBILE, { message: 'phoneNumber must be a 10 digit Colombian mobile number' })
  phoneNumber!: string;

  toDetails(): CustomerDetails {
    return { email: this.email, fullName: this.fullName, phoneNumber: this.phoneNumber };
  }
}

export class CustomerResponse {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() phoneNumber!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;

  static from(customer: Customer): CustomerResponse {
    return Object.assign(new CustomerResponse(), customer);
  }
}
