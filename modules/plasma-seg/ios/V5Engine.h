#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Chạy V5 trên ảnh tĩnh, ngoài luồng giao diện. Không tải mô hình, không gửi ảnh đi.
@interface V5Engine : NSObject
/// Trả "rộng:cao:base64" của mặt nạ bit đã bỏ đệm, theo hàng, bit thấp trước. Cùng định dạng với Android.
- (nullable NSString *)segment:(NSString *)uri error:(NSError **)error;
- (void)close;
@end

NS_ASSUME_NONNULL_END
