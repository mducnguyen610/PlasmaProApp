/** Nháp của bác sĩ. Không phải hồ sơ: không API nào khác đọc bảng này. */
import { Body, Controller, Get, HttpCode, Param, ParseEnumPipe, PipeTransform, Post, Put, StreamableFile, UploadedFile, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { notFound } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { storagePath } from '../images/storage.js';
import { CloseDraft, DRAFT_ID, type DraftKind, KINDS, SaveDraft } from './dto.js';
import { DraftsService } from './service.js';

const Kind = new ParseEnumPipe(Object.fromEntries(KINDS.map((k) => [k, k])));
const Id: PipeTransform<string, string> = { transform: (value) => { if (!DRAFT_ID.test(value)) throw new BadRequestException('Mã nháp không hợp lệ.'); return value; } };

@ApiTags('Nháp')
@ApiBearerAuth()
@Roles('doctor')
@Controller('drafts')
export class DraftsController {
  constructor(private readonly drafts: DraftsService) {}

  @Get()
  list(@CurrentUser() user: User) { return this.drafts.list(user); }

  @Put(':kind/:id')
  save(@CurrentUser() user: User, @Param('kind', Kind) kind: DraftKind, @Param('id', Id) id: string, @Body() body: SaveDraft) { return this.drafts.save(user, kind, id, body); }

  @Post(':kind/:id/close') @HttpCode(200)
  close(@CurrentUser() user: User, @Param('kind', Kind) kind: DraftKind, @Param('id', Id) id: string, @Body() body: CloseDraft) { return this.drafts.close(user, kind, id, body); }

  @Post('capture/:id/files/:key')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } })
  addFile(@CurrentUser() user: User, @Param('id', Id) id: string, @Param('key', Id) key: string, @UploadedFile() file?: Express.Multer.File) { return this.drafts.addFile(user, id, key, file); }

  @Get('capture/:id/files/:key')
  async file(@CurrentUser() user: User, @Param('id', Id) id: string, @Param('key', Id) key: string) {
    const { storage_key, mime } = await this.drafts.file(user, id, key);
    if (!(await stat(storagePath(storage_key)).catch(() => null))) throw notFound();
    return new StreamableFile(createReadStream(storagePath(storage_key)), { type: mime });
  }
}
