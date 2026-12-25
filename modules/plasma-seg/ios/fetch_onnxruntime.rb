require 'digest'
require 'fileutils'
require 'tmpdir'

# Lấy onnxruntime.xcframework từ gói chính thức của Microsoft trên nuget.org. Lý do không dùng pod: xem README.md.
module PlasmaSegOnnxRuntime
  # Cùng phiên bản với android/build.gradle.
  VERSION = '1.22.0'
  SHA256 = 'd571e63a2329baacb713f441e65ad75284de354db6e1ac435fe4bebbb417986a'
  URL = "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/#{VERSION}/microsoft.ml.onnxruntime.#{VERSION}.nupkg"

  # Trả đường dẫn xcframework tính từ thư mục podspec.
  def self.fetch(root)
    vendor = "ios/vendor/onnxruntime-#{VERSION}"
    target = File.join(root, vendor)
    unless File.directory?(target)
      FileUtils.mkdir_p(File.dirname(target))
      # Giải nén ở thư mục tạm cùng ổ đĩa rồi đổi tên, để lần tải dở không bị coi là đã xong.
      Dir.mktmpdir('.tai-', File.dirname(target)) do |tmp|
        package = File.join(tmp, 'package.zip')
        run('curl', '-fsSL', '--retry', '3', '-o', package, URL)
        raise 'PlasmaSeg: gói ONNX Runtime sai mã SHA-256' unless Digest::SHA256.file(package).hexdigest == SHA256
        inner = 'runtimes/ios/native/onnxruntime.xcframework.zip'
        run('unzip', '-q', package, inner, 'LICENSE', '-d', tmp)
        out = File.join(tmp, 'out')
        run('unzip', '-q', File.join(tmp, inner), '-d', out)
        FileUtils.mv(File.join(tmp, 'LICENSE'), out)
        File.rename(out, target)
      end
    end
    "#{vendor}/onnxruntime.xcframework"
  end

  def self.run(*command)
    raise "PlasmaSeg: không chạy được #{command.first} khi lấy ONNX Runtime" unless system(*command)
  end
end
