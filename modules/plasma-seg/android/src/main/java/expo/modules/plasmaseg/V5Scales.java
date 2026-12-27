package expo.modules.plasmaseg;

/**
 * Chọn cỡ ảnh đưa vào V5. Mạng nhận tốt vết chiếm phần nhỏ của khung 512 và bỏ sót vết chiếm phần lớn,
 * nên lượt đầu tìm vết trên ảnh thu nhỏ, lượt sau đưa vết về cỡ mạng nhận tốt.
 * Không dùng lớp Android để kiểm thử được bằng JVM. Các hằng số trùng với scripts/cong-cu/v5/predict.py.
 */
final class V5Scales {
  static final int SIDE = 512;
  /** Tỉ lệ cạnh dài của ảnh so với khung 512. Phần tử đầu là lượt tìm vết. */
  static final float[] SCALES = {0.25f, 0.4f, 0.6f, 1f};
  /** Cạnh dài mong muốn của vết trong khung 512. Chọn trên các ảnh chẵn của FUSeg validation, đối chiếu trên ảnh lẻ. */
  static final float WOUND_SIDE = 50;
  static final float MIN_AREA_FRACTION = 0.0002f;
  /** Lượt đầu lâu hơn mức này thì không chạy thêm nếu đã thấy vết, tránh quá hạn chờ 12 giây của ứng dụng. */
  static final long SLOW_NANOS = 5_000_000_000L;

  interface Net {
    /** Đặt ảnh cỡ w × h vào giữa khung và trả xác suất của đúng w × h điểm đó, theo hàng. */
    float[] run(int w, int h) throws Exception;
  }

  private V5Scales() {}

  static int[] fit(int srcW, int srcH, float scale) {
    float k = SIDE * scale / Math.max(srcW, srcH);
    return new int[]{Math.max(1, Math.round(srcW * k)), Math.max(1, Math.round(srcH * k))};
  }

  /** Trên CPU ARM, sigmoid của ONNX Runtime có thể ra -6e-8. Đưa về 0..1, còn NaN và giá trị sai hẳn vẫn bị loại. */
  static float probability(float p) {
    if (!(p >= -1e-4f && p <= 1 + 1e-4f)) throw new IllegalArgumentException("Invalid probability");
    return Math.max(0, Math.min(1, p));
  }

  /** Mặt nạ nhị phân cỡ fit(srcW, srcH, 1), bit thấp trước. */
  static byte[] mask(int srcW, int srcH, Net net) throws Exception {
    int[] full = fit(srcW, srcH, 1), small = fit(srcW, srcH, SCALES[0]);
    long start = System.nanoTime();
    float[] coarse = net.run(small[0], small[1]);
    boolean slow = System.nanoTime() - start > SLOW_NANOS;
    float extent = largestExtent(coarse, small[0], small[1]);
    float scale = extent == 0 ? 1 : slow ? SCALES[0] : choose(extent);
    if (scale != SCALES[0]) {
      int[] size = fit(srcW, srcH, scale);
      byte[] fine = threshold(net.run(size[0], size[1]), size[0], size[1], full[0], full[1]);
      if (extent == 0 || !blank(fine)) return fine;
    }
    return threshold(coarse, small[0], small[1], full[0], full[1]);
  }

  /** extent: cạnh dài của vết so với cạnh dài của ảnh. */
  static float choose(float extent) {
    float best = SCALES[0], gap = Float.MAX_VALUE;
    for (float s : SCALES) {
      float d = (float) Math.abs(Math.log(s * extent * SIDE / WOUND_SIDE));
      if (d < gap) { gap = d; best = s; }
    }
    return best;
  }

  /** Cạnh dài của vùng liên thông lớn nhất, 0 khi không có vùng đủ lớn. */
  static float largestExtent(float[] prob, int w, int h) {
    boolean[] seen = new boolean[w * h];
    int[] queue = new int[w * h];
    int most = 0;
    float extent = 0;
    for (int first = 0; first < w * h; first++) {
      if (seen[first] || prob[first] < 0.5f) continue;
      int count = 1, x0 = w, x1 = 0, y0 = h, y1 = 0;
      queue[0] = first;
      seen[first] = true;
      for (int k = 0; k < count; k++) {
        int i = queue[k], x = i % w, y = i / w;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (int side = 0; side < 4; side++) {
          int j = side == 0 ? (x > 0 ? i - 1 : -1) : side == 1 ? (x < w - 1 ? i + 1 : -1) : side == 2 ? i - w : i + w;
          if (j < 0 || j >= w * h || seen[j] || prob[j] < 0.5f) continue;
          seen[j] = true;
          queue[count++] = j;
        }
      }
      if (count > most) {
        most = count;
        extent = Math.max(x1 - x0, y1 - y0) + 1;
      }
    }
    return most < MIN_AREA_FRACTION * w * h ? 0 : extent / Math.max(w, h);
  }

  /** Phóng bản đồ xác suất bằng nội suy song tuyến tính rồi lấy ngưỡng 0,5. */
  static byte[] threshold(float[] prob, int w, int h, int outW, int outH) {
    byte[] mask = new byte[(outW * outH + 7) / 8];
    for (int y = 0; y < outH; y++) {
      float v = Math.max(0, Math.min(h - 1, (y + 0.5f) * h / outH - 0.5f));
      int j = Math.min(h - 1, (int) v), j1 = Math.min(h - 1, j + 1);
      for (int x = 0; x < outW; x++) {
        float u = Math.max(0, Math.min(w - 1, (x + 0.5f) * w / outW - 0.5f));
        int i = Math.min(w - 1, (int) u), i1 = Math.min(w - 1, i + 1);
        float a = u - i, b = v - j;
        float p = (prob[j * w + i] * (1 - a) + prob[j * w + i1] * a) * (1 - b)
            + (prob[j1 * w + i] * (1 - a) + prob[j1 * w + i1] * a) * b;
        int k = y * outW + x;
        if (p >= 0.5f) mask[k >> 3] |= (byte) (1 << (k & 7));
      }
    }
    return mask;
  }

  private static boolean blank(byte[] mask) {
    for (byte b : mask) if (b != 0) return false;
    return true;
  }
}
