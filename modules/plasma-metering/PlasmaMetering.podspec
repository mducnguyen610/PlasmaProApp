Pod::Spec.new do |s|
  s.name = 'PlasmaMetering'
  s.version = '1.0.0'
  s.summary = 'Exposure compensation for the Plasma Pro camera'
  s.description = 'Lowers the exposure of the back camera when the reference stamp is overexposed.'
  s.license = { :type => 'MIT' }
  s.author = 'Plasma Pro'
  s.homepage = 'https://docs.expo.dev/modules/'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoCamera'
  s.frameworks = 'AVFoundation'
  s.source_files = 'ios/**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
