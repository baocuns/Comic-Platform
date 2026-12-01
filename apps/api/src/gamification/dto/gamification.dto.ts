import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { GAMIFICATION_CONFIG_BOUNDS } from 'shared';

export { GAMIFICATION_CONFIG_BOUNDS };

export const ALLOWED_GAMIFICATION_KEYS = Object.keys(GAMIFICATION_CONFIG_BOUNDS);

export class GamificationConfigUpdateItemDto {
  @IsString()
  @IsIn(ALLOWED_GAMIFICATION_KEYS, { message: 'Khóa cấu hình không hợp lệ' })
  key!: string;

  @IsInt({ message: 'Giá trị cấu hình phải là số nguyên' })
  @Min(0)
  value!: number;
}

export class UpdateGamificationConfigDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => GamificationConfigUpdateItemDto)
  updates!: GamificationConfigUpdateItemDto[];
}
