import { type ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/** Đổi lỗi ràng buộc của PostgreSQL thành mã HTTP, không trả chi tiết bảng cho người gọi. */
@Catch()
export class DatabaseErrorFilter extends BaseExceptionFilter {
  catch(error: any, host: ArgumentsHost) {
    const code: string = typeof error?.code === 'string' ? error.code : '';
    if (code === '23505') return super.catch(new HttpException('Bản ghi đã tồn tại.', 409), host);
    // Thông báo của trigger (không có tên ràng buộc) viết cho người dùng.
    if (code === '23514' && !error.constraint) return super.catch(new HttpException(error.message, 400), host);
    if (/^(22|23)/.test(code)) return super.catch(new HttpException('Dữ liệu không hợp lệ hoặc không khớp nhau.', 400), host);
    return super.catch(error, host);
  }
}
