import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreateDevicePairingInput,
  type HeartbeatDeviceInput,
  paginationQuerySchema,
  type PairDeviceInput,
} from '@resid/shared';
import { z } from 'zod';

export const devicesQuerySchema = paginationQuerySchema.extend({
  merchant_id: z.uuid().optional(),
  status: z.enum(['pending', 'active', 'disabled']).optional(),
});
export type DevicesQueryInput = z.infer<typeof devicesQuerySchema>;

export class DevicesQueryDto implements DevicesQueryInput {
  @ApiPropertyOptional({ default: 1 })
  page!: number;
  @ApiPropertyOptional({ default: 25 })
  limit!: number;
  @ApiPropertyOptional()
  merchant_id?: string;
  @ApiPropertyOptional({ enum: ['pending', 'active', 'disabled'] })
  status?: 'pending' | 'active' | 'disabled';
  @ApiPropertyOptional({ enum: ['csv'] })
  export?: 'csv';
}

export class CreateDevicePairingDto implements CreateDevicePairingInput {
  @ApiProperty({ format: 'uuid' })
  card_id!: string;

  @ApiProperty({ example: 'گوشی صندوق ۱' })
  label!: string;

  @ApiPropertyOptional({ nullable: true, example: 'Irancell SIM1' })
  sim_label?: string | null;
}

export class PairDeviceDto implements PairDeviceInput {
  @ApiProperty({ example: '83920144', description: '8-digit single-use pairing code' })
  pairing_code!: string;

  @ApiProperty({ example: 'android-pixel7-001' })
  device_uuid!: string;

  @ApiPropertyOptional()
  label?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  merchant_id?: string;

  @ApiPropertyOptional()
  app_version?: string;

  @ApiPropertyOptional()
  version_code?: number;

  @ApiPropertyOptional()
  sim_label?: string;

  @ApiPropertyOptional()
  model?: string;

  @ApiPropertyOptional()
  manufacturer?: string;

  @ApiPropertyOptional()
  android_version?: string;

  @ApiPropertyOptional({ example: false })
  dev_override?: boolean;

  @ApiPropertyOptional({ minLength: 32, maxLength: 32 })
  dev_override_code?: string;
}

export class HeartbeatDeviceDto implements HeartbeatDeviceInput {
  @ApiProperty({ minimum: 0, maximum: 100, example: 88 })
  battery!: number;

  @ApiProperty({ example: 'wifi' })
  network!: string;

  @ApiProperty({ example: true })
  notif_access!: boolean;

  @ApiProperty({ example: '1.0.0' })
  app_version!: string;

  @ApiPropertyOptional({ example: 12 })
  version_code?: number;

  @ApiPropertyOptional({ example: '1.0.0' })
  version_name?: string;

  @ApiPropertyOptional({ example: 'Redmi Note 12' })
  model?: string;

  @ApiPropertyOptional({ example: '14' })
  android_version?: string;

  @ApiPropertyOptional({ example: 'Xiaomi' })
  manufacturer?: string;

  @ApiPropertyOptional({ example: false })
  battery_optimized?: boolean;

  @ApiPropertyOptional({ example: true })
  exact_alarm?: boolean;

  @ApiPropertyOptional({ example: 2 })
  sim_count?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100000, example: 0 })
  queue_depth?: number;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  last_sms_at?: string | null;

  @ApiPropertyOptional({ example: false })
  dev_override?: boolean;

  @ApiPropertyOptional({ minLength: 32, maxLength: 32 })
  dev_override_code?: string;

  @ApiPropertyOptional({ type: 'array' })
  recent_events?: HeartbeatDeviceInput['recent_events'];
}

/** Which other shop a relay phone should also carry. */
export class DeviceMerchantDto {
  @ApiProperty({ format: 'uuid' })
  merchant_id!: string;
}
