package expo.modules.plasmaseg;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.net.Uri;
import android.util.Base64;
import androidx.exifinterface.media.ExifInterface;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;

/** One session per Expo module. All decoding and inference run off the UI thread. */
final class V5Engine {
  private static final int SIDE = V5Scales.SIDE, N = SIDE * SIDE;
  private static final String HASH = "2d5674ae42736916974ef6c57fc8d3e5ca8e748a8081a3d2f7cd3979f856cc15";
  private OrtSession session;
  private boolean closed;

  private static String modelPath(Context ctx) throws Exception {
    // Install atomically in private storage. Never download weights or transmit photos.
    File model = new File(ctx.getNoBackupFilesDir(), "v5-" + HASH + ".onnx");
    if (model.isFile() && model.length() == 57304585L) return model.getPath();
    File tmp = File.createTempFile("v5-", ".tmp", ctx.getNoBackupFilesDir());
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] buffer = new byte[65536];
      try (FileOutputStream out = new FileOutputStream(tmp)) {
        for (int i = 0; i < 10; i++) {
          try (InputStream in = ctx.getAssets().open("plasmaseg/v5.part" + i)) {
            int n;
            while ((n = in.read(buffer)) > 0) {
              digest.update(buffer, 0, n);
              out.write(buffer, 0, n);
            }
          }
        }
      }
      StringBuilder hex = new StringBuilder();
      for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 255));
      if (!HASH.equals(hex.toString()) || !tmp.renameTo(model)) throw new IOException("V5 asset invalid");
      return model.getPath();
    } finally {
      if (tmp.exists()) tmp.delete();
    }
  }

  private static InputStream open(Context ctx, Uri uri) throws IOException {
    InputStream stream = ctx.getContentResolver().openInputStream(uri);
    if (stream == null) throw new IOException("Image unavailable");
    return stream;
  }

  private static Bitmap decode(Context ctx, Uri uri) throws IOException {
    if (!"file".equals(uri.getScheme()) && !"content".equals(uri.getScheme()))
      throw new IOException("Local image required");
    BitmapFactory.Options opt = new BitmapFactory.Options();
    opt.inJustDecodeBounds = true;
    try (InputStream in = open(ctx, uri)) { BitmapFactory.decodeStream(in, null, opt); }
    int side = Math.max(opt.outWidth, opt.outHeight);
    if (side <= 0) throw new IOException("Invalid image dimensions");
    opt.inSampleSize = 1;
    while (side / opt.inSampleSize > 2 * SIDE) opt.inSampleSize *= 2;
    opt.inJustDecodeBounds = false;
    Matrix matrix = new Matrix();
    try (InputStream in = open(ctx, uri)) {
      ExifInterface exif = new ExifInterface(in);
      if (exif.isFlipped()) matrix.postScale(-1, 1);
      matrix.postRotate(exif.getRotationDegrees());
    }
    Bitmap raw;
    try (InputStream in = open(ctx, uri)) { raw = BitmapFactory.decodeStream(in, null, opt); }
    if (raw == null) throw new IOException("Cannot decode image");
    Bitmap upright = Bitmap.createBitmap(raw, 0, 0, raw.getWidth(), raw.getHeight(), matrix, true);
    if (upright != raw) raw.recycle();
    return upright;
  }

  // Output is width:height:base64 of the unpadded, row-major bit mask (LSB first).
  synchronized String segment(Context ctx, String uri) throws Exception {
    if (closed) throw new IllegalStateException("Module closed");
    OrtEnvironment env = OrtEnvironment.getEnvironment();
    if (session == null) {
      try (OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
        options.setIntraOpNumThreads(2);
        session = env.createSession(modelPath(ctx), options);
      }
    }
    Bitmap src = decode(ctx, Uri.parse(uri));
    try {
      int[] size = V5Scales.fit(src.getWidth(), src.getHeight(), 1);
      byte[] mask = V5Scales.mask(src.getWidth(), src.getHeight(), (w, h) -> run(env, src, w, h));
      return size[0] + ":" + size[1] + ":" + Base64.encodeToString(mask, Base64.NO_WRAP);
    } finally {
      src.recycle();
    }
  }

  /** Vẽ ảnh cỡ w × h vào giữa khung đen 512 × 512, trả xác suất của phần ảnh. */
  private float[] run(OrtEnvironment env, Bitmap src, int w, int h) throws Exception {
    int left = (SIDE - w) / 2, top = (SIDE - h) / 2;
    Bitmap square = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
    // Thu nhỏ quá hai lần bằng một lần lọc song tuyến tính sẽ bỏ qua điểm ảnh, nên giảm dần từng nửa.
    Bitmap from = src;
    int[] pixels = new int[N];
    try {
      while (from.getWidth() >= 2 * w && from.getHeight() >= 2 * h) {
        Bitmap half = Bitmap.createScaledBitmap(from, from.getWidth() / 2, from.getHeight() / 2, true);
        if (half == from) break;
        if (from != src) from.recycle();
        from = half;
      }
      Canvas canvas = new Canvas(square);
      canvas.drawColor(Color.BLACK);
      canvas.drawBitmap(from, null, new Rect(left, top, left + w, top + h), new Paint(Paint.FILTER_BITMAP_FLAG));
      square.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE);
    } finally {
      if (from != src) from.recycle();
      square.recycle();
    }
    // The graph already includes channel normalization and the final sigmoid.
    float[] rgb = new float[3 * N];
    for (int i = 0; i < N; i++) {
      rgb[i] = Color.red(pixels[i]) / 255f;
      rgb[N + i] = Color.green(pixels[i]) / 255f;
      rgb[2 * N + i] = Color.blue(pixels[i]) / 255f;
    }
    try (OnnxTensor input = OnnxTensor.createTensor(env, FloatBuffer.wrap(rgb), new long[]{1, 3, SIDE, SIDE});
         OrtSession.Result outputs = session.run(Collections.singletonMap("rgb", input))) {
      OnnxTensor tensor = (OnnxTensor) outputs.get("probability").get();
      if (!Arrays.equals(tensor.getInfo().getShape(), new long[]{1, 1, SIDE, SIDE}))
        throw new IOException("Unexpected mask dimensions");
      FloatBuffer prob = tensor.getFloatBuffer();
      float[] out = new float[w * h];
      for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
        float p = prob.get((y + top) * SIDE + x + left);
        if (!(p >= 0 && p <= 1)) throw new IOException("Invalid probability");
        out[y * w + x] = p;
      }
      return out;
    }
  }

  synchronized void close() {
    closed = true;
    if (session != null) {
      try { session.close(); } catch (OrtException ignored) { /* Module is being destroyed. */ }
      session = null;
    }
  }
}
