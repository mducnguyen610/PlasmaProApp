package expo.modules.plasmaseg;

import java.util.ArrayList;
import java.util.List;

/**
 * Kiểm thử V5Scales với mạng giả, không cần Android hay mô hình:
 *   javac -d /tmp/v5-test scripts/cong-cu/v5/V5ScalesTest.java modules/plasma-seg/android/src/main/java/expo/modules/plasmaseg/V5Scales.java
 *   java -cp /tmp/v5-test expo.modules.plasmaseg.V5ScalesTest
 */
public final class V5ScalesTest {
  /** Vết vuông cạnh extent giữa ảnh. Mạng giả chỉ thấy vết có cạnh trong khoảng [min, max] điểm. */
  private static final class Fake implements V5Scales.Net {
    final float extent, min, max;
    final List<Integer> widths = new ArrayList<>();
    Fake(float extent, float min, float max) { this.extent = extent; this.min = min; this.max = max; }
    @Override public float[] run(int w, int h) {
      widths.add(w);
      float side = extent * Math.max(w, h);
      float[] p = new float[w * h];
      if (side < min || side > max) return p;
      for (int y = 0; y < h; y++) for (int x = 0; x < w; x++)
        if (Math.abs(x + 0.5f - w / 2f) < side / 2 && Math.abs(y + 0.5f - h / 2f) < side / 2) p[y * w + x] = 0.9f;
      return p;
    }
  }

  private static int count(byte[] mask) {
    int n = 0;
    for (byte b : mask) n += Integer.bitCount(b & 255);
    return n;
  }

  private static void check(boolean ok, String name) {
    if (!ok) throw new AssertionError(name);
  }

  private static void run(String name, Fake net, List<Integer> widths, float extent) throws Exception {
    int area = count(V5Scales.mask(1000, 1000, net));
    check(net.widths.equals(widths), name + ": các lượt chạy " + net.widths);
    float want = extent * extent * 512 * 512;
    check(Math.abs(area - want) <= 0.12f * want, name + ": diện tích " + area + ", cần " + want);
  }

  public static void main(String[] args) throws Exception {
    run("Chụp gần dùng ngay lượt đầu", new Fake(0.5f, 8, 80), List.of(128), 0.5f);
    run("Vết vừa chạy thêm cỡ giữa", new Fake(0.24f, 8, 80), List.of(128, 205), 0.24f);
    run("Vết nhỏ chạy thêm cỡ đầy đủ", new Fake(0.1f, 8, 80), List.of(128, 512), 0.1f);
    run("Lượt đầu không thấy thì chạy cỡ đầy đủ", new Fake(0.05f, 16, 80), List.of(128, 512), 0.05f);
    run("Lượt sau rỗng thì giữ kết quả lượt đầu", new Fake(0.125f, 8, 20), List.of(128, 512), 0.125f);
    run("Không có vết", new Fake(0, 1, 80), List.of(128, 512), 0);
    int[] size = V5Scales.fit(4000, 3000, 1);
    check(size[0] == 512 && size[1] == 384, "Giữ tỉ lệ ảnh");
    check(V5Scales.mask(4000, 3000, new Fake(0.2f, 8, 80)).length == (512 * 384 + 7) / 8, "Cỡ mặt nạ");
    check(V5Scales.probability(-6e-8f) == 0 && V5Scales.probability(1.0000001f) == 1 && V5Scales.probability(0.3f) == 0.3f, "Sai số làm tròn");
    for (float bad : new float[]{Float.NaN, -0.01f, 1.01f}) {
      boolean rejected = false;
      try { V5Scales.probability(bad); } catch (IllegalArgumentException e) { rejected = true; }
      check(rejected, "Loại xác suất " + bad);
    }
    System.out.println("V5ScalesTest: đạt");
  }
}
