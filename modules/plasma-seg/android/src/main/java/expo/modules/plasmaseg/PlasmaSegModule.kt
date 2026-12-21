package expo.modules.plasmaseg

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PlasmaSegModule : Module() {
  private val engine = V5Engine()

  override fun definition() = ModuleDefinition {
    Name("PlasmaSeg")
    AsyncFunction("segment") { uri: String ->
      val context = appContext.reactContext ?: error("Ứng dụng chưa sẵn sàng")
      try {
        engine.segment(context, uri)
      } catch (e: LinkageError) {
        throw IllegalStateException("Không nạp được ONNX Runtime", e)
      }
    }
    OnDestroy { engine.close() }
  }
}
