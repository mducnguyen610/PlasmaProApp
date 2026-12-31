package expo.modules.plasmametering

import androidx.camera.core.FocusMeteringAction
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import expo.modules.camera.ExpoCameraView
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

// Reuse the bound CameraX session. Never open a second camera alongside Expo.
class PlasmaMeteringModule : Module() {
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
        promise.resolve(runCatching { result.get() }.isSuccess)
      }, ContextCompat.getMainExecutor(view.context))
    }.runOnQueue(Queues.MAIN)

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
