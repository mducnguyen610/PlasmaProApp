import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsObject, IsOptional, ValidateNested } from 'class-validator';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { notFound } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { CreateAnnotation } from '../research/dto.js';
import { CaptureSetMeta, ImageMeta, parseMeta } from './dto.js';
import { ImagesService } from './service.js';
import { storagePath } from './storage.js';
import { thumbnail } from './thumbs.js';

class Share {
  @ApiProperty() @IsBoolean() shared!: boolean;
}

class Marks {
  @ApiProperty({ description: 'version đọc được lúc mở ảnh' }) @IsInt() version!: number;
  @ApiProperty() @IsObject() marks!: object;
  @ApiProperty({ required: false, description: 'Bắt buộc khi nhãn trong marks đổi. Nội dung phải trùng với marks.label; ghi thành phiên bản nhãn mới trong cùng giao dịch' })
  @IsOptional() @IsObject() @ValidateNested() @Type(() => CreateAnnotation) annotation?: CreateAnnotation;
}

const LIMITS = { fileSize: 10 * 1024 * 1024, files: 5, fields: 1, fieldSize: 200_000 };
const binary = { type: 'string', format: 'binary' } as const;

@ApiTags('Ảnh')
@ApiBearerAuth()
@Controller()
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  @Roles('doctor') @Post('wounds/:woundId/capture-sets')
  @UseInterceptors(FilesInterceptor('files', 5, { limits: LIMITS }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['meta', 'files'], properties: {
    meta: { type: 'string', description: 'JSON: {id, capturedAt, representative, visitId?, images: [{width, height}] x 5}' },
    files: { type: 'array', items: binary },
  } } })
  createSet(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string, @Body('meta') meta: string, @UploadedFiles() files: Express.Multer.File[]) {
    return this.images.createCaptureSet(user, woundId, parseMeta(CaptureSetMeta, meta), files ?? []);
  }

  @Roles('patient') @Post('wounds/:woundId/photos')
  @UseInterceptors(FileInterceptor('file', { limits: LIMITS }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['meta', 'file'], properties: {
    meta: { type: 'string', description: 'JSON: {width, height, id?, capturedAt?}' }, file: binary,
  } } })
  createPhoto(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string, @Body('meta') meta: string, @UploadedFile() file?: Express.Multer.File) {
    return this.images.createPatientPhoto(user, woundId, parseMeta(ImageMeta, meta), file);
  }

  @Roles('doctor', 'patient') @Get('wounds/:woundId/images')
  list(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string) {
    return this.images.list(user, woundId);
  }

  @Roles('doctor', 'patient') @Get('images/:id/file')
  @ApiQuery({ name: 'size', required: false, enum: ['thumb'], description: 'thumb: ảnh thu nhỏ JPEG cho danh sách' })
  async file(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Query('size') size?: string) {
    const image = await this.images.file(user, id, size === 'thumb');
    const path = storagePath(image.storage_key);
    // Dữ liệu mô phỏng chỉ có thông tin ảnh, không có tệp.
    if (!(await stat(path).catch(() => null))) throw notFound();
    const small = size === 'thumb' ? await thumbnail(image.storage_key) : null;
    if (small) return new StreamableFile(small, { type: 'image/jpeg' });
    return new StreamableFile(createReadStream(path), { type: image.mime });
  }

  @Roles('doctor') @Get('images/:id/results')
  results(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.images.results(user, id);
  }

  @Roles('doctor') @Patch('images/:id/marks')
  marks(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: Marks) {
    return this.images.setMarks(user, id, body.version, body.marks, body.annotation);
  }

  @Roles('doctor') @Patch('images/:id/share')
  share(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: Share) {
    return this.images.share(user, id, body.shared);
  }
}
