import AVFoundation
import CoreImage
import ExpoCamera
import ExpoModulesCore
import UIKit

/// Đọc hình từ luồng của chính phiên camera Expo, không chụp ảnh. Chỉ xử lý khung khi có người chờ.
private final class FrameTap: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  weak var session: AVCaptureSession?
  private let output = AVCaptureVideoDataOutput()
  private let queue = DispatchQueue(label: "vn.edu.hust.plasmapro.frame")
  private let context = CIContext(options: [.cacheIntermediates: false])
  private var waiting: [Int: (CGImage?) -> Void] = [:]
  private var serial = 0
  private var last: CGImage?

  init(session: AVCaptureSession) {
    self.session = session
    super.init()
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.alwaysDiscardsLateVideoFrames = true
    output.setSampleBufferDelegate(self, queue: queue)
  }

  /// Gọi trên hàng đợi của phiên camera. Expo gỡ mọi đầu ra khi đóng phiên nên phải kiểm lại mỗi lần.
  func attach() -> Bool {
    guard let session else { return false }
    if session.outputs.contains(output) { return true }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    guard session.canAddOutput(output) else { return false }
    session.addOutput(output)
    if let connection = output.connection(with: .video), connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
    }
    return true
  }

  /// Khung kế tiếp. Camera không trả khung thì trả nil để ứng dụng quay về cách chụp ảnh nhỏ.
  func next(_ done: @escaping (CGImage?) -> Void) {
    queue.async {
      self.serial += 1
      let id = self.serial
      self.waiting[id] = done
      self.queue.asyncAfter(deadline: .now() + 1.5) { [weak self] in
        self?.waiting.removeValue(forKey: id)?(nil)
      }
    }
  }

  /// Một vùng của khung vừa trả, tọa độ 0..1.
  func patch(_ area: CGRect, _ done: @escaping (CGImage?) -> Void) {
    queue.async {
      guard let whole = self.last else { return done(nil) }
      let width = CGFloat(whole.width), height = CGFloat(whole.height)
      done(whole.cropping(to: CGRect(
        x: (area.minX * width).rounded(), y: (area.minY * height).rounded(),
        width: (area.width * width).rounded(), height: (area.height * height).rounded()
      )))
    }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard !waiting.isEmpty, let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let image = CIImage(cvPixelBuffer: buffer)
    last = context.createCGImage(image, from: image.extent)
    let ready = waiting
    waiting = [:]
    ready.values.forEach { $0(last) }
  }
}

private func jpeg(_ image: CGImage?, width: Int?, quality: Int) -> String? {
  guard let image else { return nil }
  var picture = UIImage(cgImage: image)
  if let width, width > 0, width < image.width {
    let size = CGSize(width: width, height: max(1, image.height * width / image.width))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    picture = UIGraphicsImageRenderer(size: size, format: format).image { _ in
      picture.draw(in: CGRect(origin: .zero, size: size))
    }
  }
  return picture.jpegData(compressionQuality: CGFloat(min(max(quality, 1), 100)) / 100)?.base64EncodedString()
}

public final class PlasmaMeteringModule: Module {
  private var tap: FrameTap?

  public func definition() -> ModuleDefinition {
    Name("PlasmaMetering")

    AsyncFunction("frame") { (view: CameraView, width: Int, quality: Int, promise: Promise) in
      guard let session = view.session else { return promise.resolve(nil as String?) }
      let tap = self.tap?.session === session ? self.tap! : FrameTap(session: session)
      self.tap = tap
      view.sessionQueue.async {
        guard session.isRunning, tap.attach() else { return promise.resolve(nil as String?) }
        tap.next { promise.resolve(jpeg($0, width: width, quality: quality)) }
      }
    }.runOnQueue(.main)

    AsyncFunction("patch") { (x: Double, y: Double, width: Double, height: Double, quality: Int, promise: Promise) in
      guard let tap = self.tap else { return promise.resolve(nil as String?) }
      tap.patch(CGRect(x: x, y: y, width: width, height: height)) {
        promise.resolve(jpeg($0, width: nil, quality: quality))
      }
    }.runOnQueue(.main)

    // Vẫn lấy nét liên tục, chỉ đổi chỗ cần nét theo điểm người dùng chạm.
    AsyncFunction("focusAt") { (view: CameraView, x: Double, y: Double) -> Bool in
      guard
        let layer = view.layer as? AVCaptureVideoPreviewLayer,
        let device = view.session?.inputs
          .compactMap({ ($0 as? AVCaptureDeviceInput)?.device })
          .first(where: { $0.hasMediaType(.video) }),
        device.isFocusPointOfInterestSupported, device.isFocusModeSupported(.continuousAutoFocus),
        (try? device.lockForConfiguration()) != nil
      else { return false }
      defer { device.unlockForConfiguration() }
      device.focusPointOfInterest = layer.captureDevicePointConverted(
        fromLayerPoint: CGPoint(x: x * view.bounds.width, y: y * view.bounds.height))
      device.focusMode = .continuousAutoFocus
      return true
    }.runOnQueue(.main)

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
