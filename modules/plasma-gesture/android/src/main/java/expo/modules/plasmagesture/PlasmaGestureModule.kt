package expo.modules.plasmagesture

import android.graphics.Rect
import android.os.Build
import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt

// Let strokes start at the screen edge while drawing. Android honours at most 200dp per edge.
class PlasmaGestureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlasmaGesture")

    // Vertical band in dp from the top of the app content. bottom <= top clears it.
    AsyncFunction("holdEdges") { top: Double, bottom: Double ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction
      val root: View = appContext.currentActivity?.findViewById(android.R.id.content) ?: return@AsyncFunction
      if (bottom <= top) {
        root.systemGestureExclusionRects = emptyList()
        return@AsyncFunction
      }
      val density = root.resources.displayMetrics.density
      val from = (top * density).roundToInt()
      val to = (bottom * density).roundToInt()
      val edge = (48 * density).roundToInt()
      root.systemGestureExclusionRects = listOf(
        Rect(0, from, edge, to),
        Rect(root.width - edge, from, root.width, to)
      )
    }.runOnQueue(Queues.MAIN)
  }
}
