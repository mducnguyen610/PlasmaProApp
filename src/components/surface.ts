import { createContext, useContext } from 'react';

import { inkFor, type Ink, type Surface } from '@/theme';

/**
 * 14/12/2026: bề mặt đang bọc phần tử. 'stage' là nền tối của buồng chụp bác sĩ (guided-capture, luồng chụp từ hồ sơ vết
 * và chỉnh nhãn ảnh đã có). Mặc định 'light': các màn dùng chung của bệnh nhân, quản trị viên và phần còn lại không đổi màu.
 */
export const SurfaceContext = createContext<Surface>('light');
export const useSurface = () => useContext(SurfaceContext);
/** Bảng màu chữ, khối, viền theo bề mặt hiện tại (C ở nền trắng, STAGE_C ở buồng chụp). */
export const useInk = (): Ink => inkFor(useContext(SurfaceContext));
