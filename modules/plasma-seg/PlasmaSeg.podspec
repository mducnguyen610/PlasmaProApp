require_relative 'ios/fetch_onnxruntime'

# Đặt ở gốc mô-đun, không ở ios/, để dùng chung mười phần của mô hình V5 với Android.
Pod::Spec.new do |s|
  s.name = 'PlasmaSeg'
  s.version = '5.2.0'
  s.summary = 'On-device V5 wound segmentation for Plasma Pro'
  s.description = 'Runs the V5 ONNX model on still photos with ONNX Runtime on the CPU. Suggestions only, not clinically validated.'
  s.license = { :type => 'MIT' }
  s.author = 'Plasma Pro'
  s.homepage = 'https://docs.expo.dev/modules/'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.vendored_frameworks = PlasmaSegOnnxRuntime.fetch(__dir__)
  s.frameworks = 'CoreGraphics', 'ImageIO'
  s.weak_frameworks = 'CoreML'
  s.libraries = 'c++'
  s.source_files = 'ios/**/*.{h,mm,swift}'
  s.public_header_files = 'ios/V5Engine.h'
  s.private_header_files = 'ios/V5Scales.h'
  s.resource_bundles = { 'PlasmaSegModel' => ['android/src/main/assets/plasmaseg/v5.part*'] }
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20' }
end
