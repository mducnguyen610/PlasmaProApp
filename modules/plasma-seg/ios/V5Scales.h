#pragma once

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <functional>
#include <limits>
#include <stdexcept>
#include <vector>

/**
 * Bản C++ của V5Scales.java, giữ cùng hằng số và cùng phép tính. Sửa một bên thì sửa cả hai rồi chạy
 * test/V5ScalesTest.cpp. Không dùng thư viện Apple để kiểm thử được trên mọi máy.
 */
namespace plasmaseg {

constexpr int SIDE = 512;
/** Tỉ lệ cạnh dài của ảnh so với khung 512. Phần tử đầu là lượt tìm vết. */
constexpr float SCALES[] = {0.25f, 0.4f, 0.6f, 1.0f};
constexpr float WOUND_SIDE = 50;
constexpr float MIN_AREA_FRACTION = 0.0002f;
/** Lượt đầu lâu hơn mức này và đã thấy vết thì không chạy thêm, tránh quá hạn chờ 12 giây của ứng dụng. */
constexpr double SLOW_SECONDS = 5;

/** Đặt ảnh cỡ w × h vào giữa khung và trả xác suất của đúng w × h điểm đó, theo hàng. */
using Net = std::function<std::vector<float>(int w, int h)>;

inline std::array<int, 2> fit(int srcW, int srcH, float scale) {
  const float k = SIDE * scale / static_cast<float>(std::max(srcW, srcH));
  // Math.round của Java: làm tròn nửa lên.
  const auto side = [k](int d) { return std::max(1, static_cast<int>(std::floor(static_cast<double>(d * k) + 0.5))); };
  return {side(srcW), side(srcH)};
}

/** Trên CPU ARM, sigmoid của ONNX Runtime có thể ra -6e-8. Đưa về 0..1, còn NaN và giá trị sai hẳn vẫn bị loại. */
inline float probability(float p) {
  if (!(p >= -1e-4f && p <= 1 + 1e-4f)) throw std::invalid_argument("Invalid probability");
  return std::clamp(p, 0.0f, 1.0f);
}

/** extent: cạnh dài của vết so với cạnh dài của ảnh. */
inline float choose(float extent) {
  float best = SCALES[0], gap = std::numeric_limits<float>::max();
  for (float s : SCALES) {
    const float d = static_cast<float>(std::fabs(std::log(static_cast<double>(s * extent * SIDE / WOUND_SIDE))));
    if (d < gap) { gap = d; best = s; }
  }
  return best;
}

/** Cạnh dài của vùng liên thông lớn nhất, 0 khi không có vùng đủ lớn. */
inline float largestExtent(const std::vector<float> &prob, int w, int h) {
  const int n = w * h;
  std::vector<uint8_t> seen(n);
  std::vector<int> queue(n);
  int most = 0;
  float extent = 0;
  for (int first = 0; first < n; first++) {
    if (seen[first] || prob[first] < 0.5f) continue;
    int count = 1, x0 = w, x1 = 0, y0 = h, y1 = 0;
    queue[0] = first;
    seen[first] = 1;
    for (int k = 0; k < count; k++) {
      const int i = queue[k], x = i % w, y = i / w;
      x0 = std::min(x0, x); x1 = std::max(x1, x); y0 = std::min(y0, y); y1 = std::max(y1, y);
      for (int j : {x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w}) {
        if (j < 0 || j >= n || seen[j] || prob[j] < 0.5f) continue;
        seen[j] = 1;
        queue[count++] = j;
      }
    }
    if (count > most) {
      most = count;
      extent = static_cast<float>(std::max(x1 - x0, y1 - y0) + 1);
    }
  }
  return most < MIN_AREA_FRACTION * w * h ? 0 : extent / std::max(w, h);
}

/** Phóng bản đồ xác suất bằng nội suy song tuyến tính rồi lấy ngưỡng 0,5. */
inline std::vector<uint8_t> threshold(const std::vector<float> &prob, int w, int h, int outW, int outH) {
  std::vector<uint8_t> mask((outW * outH + 7) / 8);
  for (int y = 0; y < outH; y++) {
    const float v = std::max(0.0f, std::min(h - 1.0f, (y + 0.5f) * h / outH - 0.5f));
    const int j = std::min(h - 1, static_cast<int>(v)), j1 = std::min(h - 1, j + 1);
    for (int x = 0; x < outW; x++) {
      const float u = std::max(0.0f, std::min(w - 1.0f, (x + 0.5f) * w / outW - 0.5f));
      const int i = std::min(w - 1, static_cast<int>(u)), i1 = std::min(w - 1, i + 1);
      const float a = u - i, b = v - j;
      const float p = (prob[j * w + i] * (1 - a) + prob[j * w + i1] * a) * (1 - b)
          + (prob[j1 * w + i] * (1 - a) + prob[j1 * w + i1] * a) * b;
      const int k = y * outW + x;
      if (p >= 0.5f) mask[k >> 3] |= static_cast<uint8_t>(1 << (k & 7));
    }
  }
  return mask;
}

/** Mặt nạ nhị phân cỡ fit(srcW, srcH, 1), bit thấp trước. */
inline std::vector<uint8_t> mask(int srcW, int srcH, const Net &net) {
  const auto full = fit(srcW, srcH, 1), small = fit(srcW, srcH, SCALES[0]);
  const auto start = std::chrono::steady_clock::now();
  const std::vector<float> coarse = net(small[0], small[1]);
  const bool slow = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count() > SLOW_SECONDS;
  const float extent = largestExtent(coarse, small[0], small[1]);
  const float scale = extent == 0 ? 1 : slow ? SCALES[0] : choose(extent);
  if (scale != SCALES[0]) {
    const auto size = fit(srcW, srcH, scale);
    auto fine = threshold(net(size[0], size[1]), size[0], size[1], full[0], full[1]);
    if (extent == 0 || std::any_of(fine.begin(), fine.end(), [](uint8_t b) { return b != 0; })) return fine;
  }
  return threshold(coarse, small[0], small[1], full[0], full[1]);
}

}  // namespace plasmaseg
