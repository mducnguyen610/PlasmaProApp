// Chọn bản cần dựng bằng EXPO_PUBLIC_APP_VARIANT (day-du hoặc thu-thap). Không đặt thì dựng bản đầy đủ theo app.json.
// Chức năng của từng bản khai báo ở src/lib/variant.ts.
module.exports = ({ config }) => {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT || 'day-du';
  if (variant === 'day-du') return config;
  if (variant !== 'thu-thap')
    throw new Error(`EXPO_PUBLIC_APP_VARIANT không hợp lệ: ${variant}. Chọn day-du hoặc thu-thap.`);
  return {
    ...config,
    name: 'Plasma Pro Thu thập',
    scheme: 'plasmaprothuthap',
    icon: './assets/images/thu-thap/icon.png',
    web: { ...config.web, favicon: './assets/images/thu-thap/icon.png' },
    ios: { ...config.ios, bundleIdentifier: 'vn.edu.hust.plasmapro.thuthap' },
    android: {
      ...config.android,
      package: 'vn.edu.hust.plasmapro.thuthap',
      // Ảnh bệnh nhân thật không được sao lưu tự động lên tài khoản Google của máy.
      allowBackup: false,
      adaptiveIcon: {
        backgroundColor: '#0F5F59',
        foregroundImage: './assets/images/thu-thap/android-icon-foreground.png',
        monochromeImage: './assets/images/thu-thap/android-icon-foreground.png',
      },
    },
    plugins: config.plugins.map((plugin) =>
      Array.isArray(plugin) && plugin[0] === 'expo-splash-screen'
        ? [plugin[0], { ...plugin[1], backgroundColor: '#0F5F59', image: './assets/images/thu-thap/splash-icon.png' }]
        : plugin,
    ),
  };
};
