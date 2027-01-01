package expo.modules.plasmametering

import android.graphics.Bitmap
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.util.Base64
import android.view.Surface
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import expo.modules.camera.ExpoCameraView
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

// Reuse the bound CameraX session. Never open a second camera alongside Expo.
class PlasmaMeteringModule : Module() {
  private val encoder = Executors.newSingleThreadExecutor()

  // Full-resolution copy of the last frame handed out. Touched only on the encoder thread.
  private var last: Bitmap? = null

  private fun jpeg(bitmap: Bitmap, quality: Int): String {
    val bytes = ByteArrayOutputStream().use { out ->
      bitmap.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(1, 100), out)
      out.toByteArray()
    }
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  // Mains power in Vietnam is 50 Hz. Left on auto, the Sony XQ-AS52 detected 60 Hz and exposed for 1/60 s,
  // which makes bright and dark bands roll over the viewfinder under lamps.
  @OptIn(ExperimentalCamera2Interop::class)
  private fun antiband(camera: Camera): Boolean {
    val mode = CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_50HZ
    val modes = Camera2CameraInfo.from(camera.cameraInfo)
      .getCameraCharacteristic(CameraCharacteristics.CONTROL_AE_AVAILABLE_ANTIBANDING_MODES)
    if (modes == null || mode !in modes) return false
    // Adds to the options already set by CameraX and Expo.
    Camera2CameraControl.from(camera.cameraControl).addCaptureRequestOptions(
      CaptureRequestOptions.Builder()
        .setCaptureRequestOption(CaptureRequest.CONTROL_AE_ANTIBANDING_MODE, mode)
        .build()
    )
    return true
  }

  override fun definition() = ModuleDefinition {
    Name("PlasmaMetering")

    AsyncFunction("meter") { view: ExpoCameraView, x: Double, y: Double, focus: Boolean, promise: Promise ->
      val camera = view.camera
      val preview = (0 until view.childCount).map { view.getChildAt(it) }
        .filterIsInstance<PreviewView>().firstOrNull()
      if (camera == null || preview == null || preview.width == 0 || preview.height == 0 ||
        x !in 0.0..1.0 || y !in 0.0..1.0) {
        promise.resolve(false)
        return@AsyncFunction
      }

      // PreviewView accounts for display rotation and the preview crop.
      val factory = preview.meteringPointFactory
      val px = x.toFloat() * preview.width
      val py = y.toFloat() * preview.height
      val builder = FocusMeteringAction.Builder(
        factory.createPoint(px, py, 0.30f), FocusMeteringAction.FLAG_AE
      )
      if (focus) builder.addPoint(factory.createPoint(px, py, 0.15f), FocusMeteringAction.FLAG_AF)
      val action = builder.setAutoCancelDuration(4, TimeUnit.SECONDS).build()
      if (!camera.cameraInfo.isFocusMeteringSupported(action)) {
        promise.resolve(false)
        return@AsyncFunction
      }
      val result = camera.cameraControl.startFocusAndMetering(action)
      result.addListener({
        // Completion is not proof of sharpness. Image checks remain independent.
        promise.resolve(runCatching { result.get().isFocusSuccessful || !focus }.getOrDefault(false))
      }, ContextCompat.getMainExecutor(view.context))
    }.runOnQueue(Queues.MAIN)

    // null: the camera is not open yet, ask again. false: not supported.
    AsyncFunction("antiband") { view: ExpoCameraView ->
      view.camera?.let { camera -> runCatching { antiband(camera) }.getOrDefault(false) }
    }.runOnQueue(Queues.MAIN)

    // Expo turns the still to match how the phone is held. Held flat over a wound that reading is random,
    // so a portrait viewfinder can produce a landscape or upside-down photo. Keep the still like the viewfinder.
    AsyncFunction("upright") { view: ExpoCameraView ->
      runCatching {
        val field = ExpoCameraView::class.java.declaredFields.first { ImageCapture::class.java.isAssignableFrom(it.type) }
        field.isAccessible = true
        (field.get(view) as ImageCapture).targetRotation = view.display?.rotation ?: Surface.ROTATION_0
      }.isSuccess
    }.runOnQueue(Queues.MAIN)

    // Copy of what the viewfinder shows. Aiming must not fire a full-size still every second:
    // it overloads the phone and the camera service can crash. Returns null when there is no picture yet.
    AsyncFunction("frame") { view: ExpoCameraView, width: Int, quality: Int, promise: Promise ->
      val preview = (0 until view.childCount).map { view.getChildAt(it) }
        .filterIsInstance<PreviewView>().firstOrNull()
      val shown = if (preview?.previewStreamState?.value == PreviewView.StreamState.STREAMING) preview.bitmap else null
      if (shown == null || shown.width == 0 || width <= 0) {
        promise.resolve(null)
        return@AsyncFunction
      }
      encoder.execute {
        runCatching {
          val height = (shown.height.toLong() * width / shown.width).toInt().coerceAtLeast(1)
          val small = Bitmap.createScaledBitmap(shown, width, height, true)
          val encoded = jpeg(small, quality)
          if (small !== shown) small.recycle()
          last?.recycle()
          last = shown
          encoded
        }.fold({ promise.resolve(it) }, { promise.resolve(null) })
      }
    }.runOnQueue(Queues.MAIN)

    // Part of the frame returned by the last "frame" call, at viewfinder resolution. Coordinates are 0..1.
    AsyncFunction("patch") { x: Double, y: Double, width: Double, height: Double, quality: Int, promise: Promise ->
      encoder.execute {
        runCatching {
          last?.let { whole ->
            val left = (x * whole.width).roundToInt().coerceIn(0, whole.width - 1)
            val top = (y * whole.height).roundToInt().coerceIn(0, whole.height - 1)
            val part = Bitmap.createBitmap(
              whole, left, top,
              (width * whole.width).roundToInt().coerceIn(1, whole.width - left),
              (height * whole.height).roundToInt().coerceIn(1, whole.height - top)
            )
            val encoded = jpeg(part, quality)
            if (part !== whole) part.recycle()
            encoded
          }
        }.fold({ promise.resolve(it) }, { promise.resolve(null) })
      }
    }

    OnDestroy {
      encoder.execute {
        last?.recycle()
        last = null
      }
      encoder.shutdown()
    }

    // Exposure compensation applies to both the preview and still photos.
    AsyncFunction("setBias") { view: ExpoCameraView, ev: Double, promise: Promise ->
      val camera = view.camera
      val state = camera?.cameraInfo?.exposureState
      if (camera == null || state == null || !state.isExposureCompensationSupported) {
        promise.resolve(false)
        return@AsyncFunction
      }
      val range = state.exposureCompensationRange
      val index = (ev / state.exposureCompensationStep.toDouble()).roundToInt().coerceIn(range.lower, range.upper)
      val result = camera.cameraControl.setExposureCompensationIndex(index)
      result.addListener({
        promise.resolve(runCatching { result.get() }.isSuccess)
      }, ContextCompat.getMainExecutor(view.context))
    }.runOnQueue(Queues.MAIN)
  }
}
