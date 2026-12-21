import { PlanCategory, PlanStatus } from '../../../generated/prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsISO8601, IsOptional, IsString, Length, Max, Min, ValidateIf } from 'class-validator';

// Trims string input before class-validator checks its format and length.
const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class CreatePlanDto {
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  title!: string;

  @Transform(trim)
  @IsString()
  @Length(10, 5000)
  description!: string;

  @IsEnum(PlanCategory)
  category!: PlanCategory;

  @Transform(trim)
  @IsString()
  @Length(2, 200)
  location!: string;

  @IsISO8601({ strict: true })
  startsAt!: string;

  @IsInt()
  @Min(2)
  @Max(10000)
  participantTarget!: number;

  @IsInt()
  @Min(1000)
  @Max(100000000)
  priceRupiah!: number;

  @IsISO8601({ strict: true })
  interestDeadline!: string;

  @IsISO8601({ strict: true })
  paymentDeadline!: string;
}

export class UpdatePlanDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  title?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(10, 5000)
  description?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(PlanCategory)
  category?: PlanCategory;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  location?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsISO8601({ strict: true })
  startsAt?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(2)
  @Max(10000)
  participantTarget?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1000)
  @Max(100000000)
  priceRupiah?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsISO8601({ strict: true })
  interestDeadline?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsISO8601({ strict: true })
  paymentDeadline?: string;
}

export class PlanQueryDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(0, 120)
  search?: string;

  @IsOptional()
  @IsEnum(PlanCategory)
  category?: PlanCategory;

  @IsOptional()
  @IsEnum(PlanStatus)
  status?: PlanStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(0, 200)
  location?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 12;
}
