import AVFoundation
import ExpoModulesCore

public final class PlasmaMeteringModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlasmaMetering")

    // Expo mở đúng camera này và độ bù sáng thuộc về thiết bị, nên không cần chạm vào phiên camera của Expo.
    // viewTag giữ cho khớp với Android.
    AsyncFunction("setBias") { (viewTag: Int, ev: Double) -> Bool in
      guard
        let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
        (try? device.lockForConfiguration()) != nil
      else { return false }
      defer { device.unlockForConfiguration() }
      let bias = min(max(Float(ev), device.minExposureTargetBias), device.maxExposureTargetBias)
      device.setExposureTargetBias(bias, completionHandler: nil)
      return true
    }
  }
}
