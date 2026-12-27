/**
 * Kiểm thử V5Scales.h với mạng giả, cùng các ca với scripts/cong-cu/v5/V5ScalesTest.java. Chạy tại thư mục gốc:
 *   g++ -std=c++20 -Wall -o /tmp/v5-scales modules/plasma-seg/test/V5ScalesTest.cpp && /tmp/v5-scales
 */
#include "../ios/V5Scales.h"

#include <bit>
#include <cstdio>
#include <cstdlib>
#include <string>

using namespace plasmaseg;

static void check(bool ok, const std::string &name) {
  if (ok) return;
  std::fprintf(stderr, "Trượt: %s\n", name.c_str());
  std::exit(1);
}

/** Vết vuông cạnh extent giữa ảnh. Mạng giả chỉ thấy vết có cạnh trong khoảng [min, max] điểm. */
static Net fake(float extent, float min, float max, std::vector<int> &widths) {
  return [=, &widths](int w, int h) {
    widths.push_back(w);
    const float side = extent * std::max(w, h);
    std::vector<float> p(w * h);
    if (side < min || side > max) return p;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++)
      if (std::fabs(x + 0.5f - w / 2.0f) < side / 2 && std::fabs(y + 0.5f - h / 2.0f) < side / 2) p[y * w + x] = 0.9f;
    return p;
  };
}

static void run(const std::string &name, float extent, float min, float max, const std::vector<int> &want) {
  std::vector<int> widths;
  int area = 0;
  for (uint8_t b : mask(1000, 1000, fake(extent, min, max, widths))) area += std::popcount(b);
  check(widths == want, name + ": các lượt chạy");
  const float expected = extent * extent * 512 * 512;
  check(std::fabs(area - expected) <= 0.12f * expected, name + ": diện tích");
}

int main() {
  run("Chụp gần dùng ngay lượt đầu", 0.5f, 8, 80, {128});
  run("Vết vừa chạy thêm cỡ giữa", 0.24f, 8, 80, {128, 205});
  run("Vết nhỏ chạy thêm cỡ đầy đủ", 0.1f, 8, 80, {128, 512});
  run("Lượt đầu không thấy thì chạy cỡ đầy đủ", 0.05f, 16, 80, {128, 512});
  run("Lượt sau rỗng thì giữ kết quả lượt đầu", 0.125f, 8, 20, {128, 512});
  run("Không có vết", 0, 1, 80, {128, 512});
  check(fit(4000, 3000, 1) == std::array<int, 2>{512, 384}, "Giữ tỉ lệ ảnh");
  std::vector<int> widths;
  check(mask(4000, 3000, fake(0.2f, 8, 80, widths)).size() == (512 * 384 + 7) / 8, "Cỡ mặt nạ");
  check(probability(-6e-8f) == 0 && probability(1.0000001f) == 1 && probability(0.3f) == 0.3f, "Sai số làm tròn");
  for (float bad : {std::numeric_limits<float>::quiet_NaN(), -0.01f, 1.01f}) {
    bool rejected = false;
    try { probability(bad); } catch (const std::invalid_argument &) { rejected = true; }
    check(rejected, "Loại xác suất sai");
  }
  std::puts("V5ScalesTest: đạt");
}
