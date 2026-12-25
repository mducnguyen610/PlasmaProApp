import { Body, Controller, ConflictException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { assertNotArchived, lockOwnedPatient, nextCode, stale, today, woundOf } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db } from '../db.js';

class CreateWound {
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ example: 'Cẳng chân phải' }) @IsString() @IsNotEmpty() @MaxLength(200) location!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() locationCode?: object;
}
class UpdateWound {
  @ApiProperty() @IsInt() version!: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) location!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() locationCode?: object;
}

const COLUMNS = `id, patient_id AS "patientId", code, location, location_code AS "locationCode",
  to_char(start_date, 'YYYY-MM-DD') AS "startDate", status, version`;

@ApiTags('Vết thương')
@ApiBearerAuth()
@Roles('doctor')
@Controller()
export class WoundsController {
  constructor(private readonly db: Db) {}

  @Post('patients/:patientId/wounds')
  create(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string, @Body() body: CreateWound) {
    return this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, patientId, { allowArchived: true });
      if (body.id) {
        const { rows: [existing] } = await tx.query(`SELECT ${COLUMNS} FROM wound WHERE id = $1`, [body.id]);
        if (existing) {
          if (existing.patientId !== patientId) throw new ConflictException('Mã vết thương đã được dùng.');
          return existing;
        }
      }
      assertNotArchived(patient);
      const { rows: [wound] } = await tx.query(
        `INSERT INTO wound (id, patient_id, code, location, location_code, start_date)
         VALUES (coalesce($1, uuidv7()), $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
        [body.id, patientId, await nextCode(tx, 'wound', 'VT', patientId), body.location, body.locationCode && JSON.stringify(body.locationCode), today()],
      );
      await audit(tx, { actorId: user.id, action: 'wound_create', patientId, targetType: 'wound', targetId: wound.id });
      return wound;
    });
  }

  @Patch('wounds/:id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateWound) {
    return this.db.transaction(async (tx) => {
      const { patient_id } = await woundOf(tx, id);
      await lockOwnedPatient(tx, user, patient_id);
      const { rows: [before] } = await tx.query(`SELECT ${COLUMNS} FROM wound WHERE id = $1`, [id]);
      const { rows: [after] } = await tx.query(
        `UPDATE wound SET location = $3, location_code = coalesce($4, location_code) WHERE id = $1 AND version = $2 RETURNING ${COLUMNS}`,
        [id, body.version, body.location, body.locationCode && JSON.stringify(body.locationCode)],
      );
      if (!after) throw stale();
      await audit(tx, { actorId: user.id, action: 'wound_update', patientId: patient_id, targetType: 'wound', targetId: id, before, after });
      return after;
    });
  }
}
