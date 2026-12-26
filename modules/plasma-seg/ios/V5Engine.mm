#import "V5Engine.h"

#import <CommonCrypto/CommonDigest.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>

#include <array>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

#include <onnxruntime/onnxruntime_cxx_api.h>

#include "V5Scales.h"

using namespace plasmaseg;

namespace {

constexpr int N = SIDE * SIDE;
constexpr NSUInteger MODEL_BYTES = 57304585;
NSString *const MODEL_HASH = @"2d5674ae42736916974ef6c57fc8d3e5ca8e748a8081a3d2f7cd3979f856cc15";

struct ImageRelease { void operator()(CGImageRef image) const { CGImageRelease(image); } };
using Image = std::unique_ptr<CGImage, ImageRelease>;

/** Ghép mười phần trong gói ứng dụng và kiểm tra mã băm. */
NSData *modelData() {
  NSBundle *host = [NSBundle bundleForClass:V5Engine.class];
  NSURL *url = [host URLForResource:@"PlasmaSegModel" withExtension:@"bundle"]
      ?: [NSBundle.mainBundle URLForResource:@"PlasmaSegModel" withExtension:@"bundle"];
  NSBundle *bundle = url ? [NSBundle bundleWithURL:url] : nil;
  NSMutableData *model = [NSMutableData dataWithCapacity:MODEL_BYTES];
  for (int i = 0; i < 10; i++) {
    NSURL *file = [bundle URLForResource:[NSString stringWithFormat:@"v5.part%d", i] withExtension:nil];
    NSData *part = file ? [NSData dataWithContentsOfURL:file options:NSDataReadingMappedIfSafe error:nil] : nil;
    if (!part) throw std::runtime_error("V5 asset missing");
    [model appendData:part];
  }
  unsigned char digest[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(model.bytes, static_cast<CC_LONG>(model.length), digest);
  NSMutableString *hex = [NSMutableString string];
  for (unsigned char b : digest) [hex appendFormat:@"%02x", b];
  if (model.length != MODEL_BYTES || ![hex isEqualToString:MODEL_HASH]) throw std::runtime_error("V5 asset invalid");
  return model;
}

/** Ảnh đã xoay theo EXIF, cạnh dài tối đa 1024 điểm. */
Image decode(NSString *uri) {
  NSURL *url = [NSURL URLWithString:uri];
  if (!url.isFileURL) throw std::runtime_error("Local image required");
  CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)url, nullptr);
  if (!source) throw std::runtime_error("Image unavailable");
  NSDictionary *options = @{
    (id)kCGImageSourceCreateThumbnailFromImageAlways: @YES,
    (id)kCGImageSourceCreateThumbnailWithTransform: @YES,
    (id)kCGImageSourceThumbnailMaxPixelSize: @(2 * SIDE),
  };
  Image image(CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)options));
  CFRelease(source);
  if (!image) throw std::runtime_error("Cannot decode image");
  return image;
}

/** Vẽ ảnh cỡ w × h vào giữa khung đen 512 × 512, trả xác suất của phần ảnh. */
std::vector<float> run(Ort::Session &session, CGImageRef image, int w, int h) {
  const int left = (SIDE - w) / 2, top = (SIDE - h) / 2;
  std::vector<uint8_t> pixels(4 * N);
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(pixels.data(), SIDE, SIDE, 8, 4 * SIDE, space,
      static_cast<uint32_t>(kCGImageAlphaNoneSkipLast) | static_cast<uint32_t>(kCGBitmapByteOrder32Big));
  CGColorSpaceRelease(space);
  if (!context) throw std::runtime_error("Cannot create bitmap");
  CGContextSetInterpolationQuality(context, kCGInterpolationHigh);
  // Gốc tọa độ của CoreGraphics ở dưới, còn bộ nhớ bắt đầu từ hàng trên cùng.
  CGContextDrawImage(context, CGRectMake(left, SIDE - top - h, w, h), image);
  CGContextRelease(context);

  // Đồ thị đã có phép chuẩn hóa kênh màu và sigmoid.
  std::vector<float> rgb(3 * N);
  for (int i = 0; i < N; i++)
    for (int c = 0; c < 3; c++) rgb[c * N + i] = pixels[4 * i + c] / 255.0f;
  const std::array<int64_t, 4> shape = {1, 3, SIDE, SIDE};
  const auto memory = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
  Ort::Value input = Ort::Value::CreateTensor<float>(memory, rgb.data(), rgb.size(), shape.data(), shape.size());
  const char *inputs[] = {"rgb"}, *outputs[] = {"probability"};
  auto result = session.Run(Ort::RunOptions{nullptr}, inputs, &input, 1, outputs, 1);
  if (result[0].GetTensorTypeAndShapeInfo().GetShape() != std::vector<int64_t>{1, 1, SIDE, SIDE})
    throw std::runtime_error("Unexpected mask dimensions");
  const float *prob = result[0].GetTensorData<float>();
  std::vector<float> out(w * h);
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
    out[y * w + x] = probability(prob[(y + top) * SIDE + x + left]);
  }
  return out;
}

}  // namespace

@implementation V5Engine {
  std::unique_ptr<Ort::Env> _env;
  std::unique_ptr<Ort::Session> _session;
  BOOL _closed;
}

- (nullable NSString *)segment:(NSString *)uri error:(NSError **)error {
  NSString *output = nil;
  std::string failure;
  // Mỗi lần chỉ chạy một ảnh. close đợi lượt đang chạy xong.
  @synchronized(self) {
    @autoreleasepool {
      try {
        if (_closed) throw std::runtime_error("Module closed");
        if (!_session) {
          if (!_env) _env = std::make_unique<Ort::Env>(ORT_LOGGING_LEVEL_WARNING, "PlasmaSeg");
          Ort::SessionOptions options;
          options.SetIntraOpNumThreads(2);
          NSData *model = modelData();
          _session = std::make_unique<Ort::Session>(*_env, model.bytes, model.length, options);
        }
        const Image image = decode(uri);
        const int width = static_cast<int>(CGImageGetWidth(image.get()));
        const int height = static_cast<int>(CGImageGetHeight(image.get()));
        const auto size = fit(width, height, 1);
        const auto bits = mask(width, height, [&](int w, int h) { return run(*_session, image.get(), w, h); });
        NSString *encoded = [[NSData dataWithBytes:bits.data() length:bits.size()] base64EncodedStringWithOptions:0];
        output = [NSString stringWithFormat:@"%d:%d:%@", size[0], size[1], encoded];
      } catch (const std::exception &e) {
        failure = e.what();
      }
    }
  }
  // Tạo lỗi ngoài autoreleasepool để nơi gọi còn đọc được. Không chép đường dẫn ảnh vào thông báo.
  if (!output && error) *error = [NSError errorWithDomain:@"PlasmaSeg" code:1
      userInfo:@{NSLocalizedDescriptionKey: [NSString stringWithFormat:@"V5: %s", failure.c_str()]}];
  return output;
}

- (void)close {
  @synchronized(self) {
    _closed = YES;
    _session.reset();
    _env.reset();
  }
}

@end
